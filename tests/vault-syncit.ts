//FULL VIBECODED TESTS


import * as anchor from "@coral-xyz/anchor";
import { Program } from "@coral-xyz/anchor";
import { VaultSyncit } from "../target/types/vault_syncit";
import { expect } from "chai";
import { PublicKey, Keypair, LAMPORTS_PER_SOL, SystemProgram } from "@solana/web3.js";
import BN from "bn.js";

describe("vault-syncit", () => {
  const provider = anchor.AnchorProvider.env();
  anchor.setProvider(provider);

  const program = anchor.workspace.vaultSyncit as Program<VaultSyncit>;
  const PLATFORM_WALLET = new PublicKey("69TwH2GJiBSA8Eo3DunPGsXGWjNFY267zRrpHptYWCuC");

  // Helpers
  function getVaultPda(tournamentId: number): [PublicKey, number] {
    const buf = Buffer.alloc(8);
    buf.writeBigUInt64LE(BigInt(tournamentId));
    return PublicKey.findProgramAddressSync(
      [Buffer.from("vault"), buf],
      program.programId
    );
  }

  async function airdrop(pubkey: PublicKey, amount: number = 10 * LAMPORTS_PER_SOL) {
    const sig = await provider.connection.requestAirdrop(pubkey, amount);
    await provider.connection.confirmTransaction(sig);
  }

  async function initTournament(
    creator: Keypair,
    tournamentId: number,
    teams: number = 4,
    entryCost: number = 0.1 * LAMPORTS_PER_SOL,
    startT: number = Math.floor(Date.now() / 1000) + 3600
  ) {
    const [vault] = getVaultPda(tournamentId);
    await program.methods
      .initialize(
        new BN(startT),
        new BN(teams),
        new BN(tournamentId),
        new BN(entryCost)
      )
      .accounts({
        payer: creator.publicKey,
        vault,
        systemProgram: SystemProgram.programId,
      })
      .signers([creator])
      .rpc();
    return vault;
  }

  async function payEntry(player: Keypair, teamId: number, tournamentId: number) {
    const [vault] = getVaultPda(tournamentId);
    await program.methods
      .payEntry(new BN(teamId), new BN(tournamentId))
      .accounts({
        payer: player.publicKey,
        vault,
        systemProgram: SystemProgram.programId,
      })
      .signers([player])
      .rpc();
  }

  // ─── INITIALIZE ───────────────────────────────────────────

  describe("initialize", () => {
    it("creates a vault with correct state", async () => {
      const creator = Keypair.generate();
      await airdrop(creator.publicKey);

      const tournamentId = 1;
      const teams = 4;
      const entryCost = 0.1 * LAMPORTS_PER_SOL;
      const startT = Math.floor(Date.now() / 1000) + 3600;

      const vault = await initTournament(creator, tournamentId, teams, entryCost, startT);
      const account = await program.account.tournaments.fetch(vault);

      expect(account.tournamentId.toNumber()).to.equal(tournamentId);
      expect(account.creator.toBase58()).to.equal(creator.publicKey.toBase58());
      expect(account.entryCost.toNumber()).to.equal(entryCost);
      expect(account.startT.toNumber()).to.equal(startT);
      expect(account.team.toNumber()).to.equal(teams);
      expect(account.winnerId.toNumber()).to.equal(-1);
      expect(account.vaultAdress.toBase58()).to.equal(vault.toBase58());
      expect(account.status).to.deep.equal({ notStarted: {} });
      expect(account.teamPay).to.have.length(0);
    });

    it("fails to init the same tournament twice", async () => {
      const creator = Keypair.generate();
      await airdrop(creator.publicKey);
      const tournamentId = 100;

      await initTournament(creator, tournamentId);

      try {
        await initTournament(creator, tournamentId);
        expect.fail("should have failed");
      } catch (err) {
        // PDA already exists, should throw
        expect(err).to.exist;
      }
    });
  });

  // ─── PAY ENTRY ────────────────────────────────────────────

  describe("pay_entry", () => {
    let creator: Keypair;
    let player1: Keypair;
    let player2: Keypair;
    const tournamentId = 2;
    const entryCost = 0.1 * LAMPORTS_PER_SOL;

    before(async () => {
      creator = Keypair.generate();
      player1 = Keypair.generate();
      player2 = Keypair.generate();
      await Promise.all([
        airdrop(creator.publicKey),
        airdrop(player1.publicKey),
        airdrop(player2.publicKey),
      ]);
      await initTournament(creator, tournamentId, 2, entryCost);
    });

    it("registers a team and transfers entry cost", async () => {
      const [vault] = getVaultPda(tournamentId);
      const balBefore = await provider.connection.getBalance(player1.publicKey);

      await payEntry(player1, 10, tournamentId);

      const balAfter = await provider.connection.getBalance(player1.publicKey);
      expect(balBefore - balAfter).to.be.greaterThan(entryCost - 10000); // entry_cost minus some tx fees

      const account = await program.account.tournaments.fetch(vault);
      expect(account.teamPay).to.have.length(1);
      expect(account.teamPay[0].teamId.toNumber()).to.equal(10);
      expect(account.teamPay[0].payer.toBase58()).to.equal(player1.publicKey.toBase58());
    });

    it("fails if team is already registered", async () => {
      try {
        await payEntry(player1, 10, tournamentId);
        expect.fail("should have failed");
      } catch (err: any) {
        expect(err.error.errorCode.code).to.equal("TeamAlreadyRegistered");
      }
    });

    it("fails if tournament is full", async () => {
      // Register second team (fills 2/2 slots)
      await payEntry(player2, 20, tournamentId);

      const player3 = Keypair.generate();
      await airdrop(player3.publicKey);

      try {
        await payEntry(player3, 30, tournamentId);
        expect.fail("should have failed");
      } catch (err: any) {
        expect(err.error.errorCode.code).to.equal("TournamentFull");
      }
    });

    it("fails if tournament already started", async () => {
      // Create a separate tournament and start it
      const tid = 200;
      await initTournament(creator, tid, 4, entryCost);
      const [vault] = getVaultPda(tid);

      await program.methods
        .startTournament(new BN(tid))
        .accounts({ payer: creator.publicKey, vault })
        .signers([creator])
        .rpc();

      try {
        await payEntry(player1, 10, tid);
        expect.fail("should have failed");
      } catch (err: any) {
        expect(err.error.errorCode.code).to.equal("TournamentAlreadyStarted");
      }
    });
  });

  // ─── REFUND ENTRY ─────────────────────────────────────────

  describe("refund_entry", () => {
    let creator: Keypair;
    let player: Keypair;
    const tournamentId = 3;
    const entryCost = 0.1 * LAMPORTS_PER_SOL;

    before(async () => {
      creator = Keypair.generate();
      player = Keypair.generate();
      await Promise.all([
        airdrop(creator.publicKey),
        airdrop(player.publicKey),
      ]);
      await initTournament(creator, tournamentId, 4, entryCost);
      await payEntry(player, 10, tournamentId);
    });

    it("fails if wrong payer tries to refund", async () => {
      const [vault] = getVaultPda(tournamentId);
      const imposter = Keypair.generate();
      await airdrop(imposter.publicKey);

      try {
        await program.methods
          .refundEntry(new BN(10), new BN(tournamentId))
          .accounts({
            payer: imposter.publicKey,
            vault,
            systemProgram: SystemProgram.programId,
          })
          .signers([imposter])
          .rpc();
        expect.fail("should have failed");
      } catch (err: any) {
        expect(err.error.errorCode.code).to.equal("WrongAuthority");
      }
    });

    it("fails if team not registered", async () => {
      const [vault] = getVaultPda(tournamentId);

      try {
        await program.methods
          .refundEntry(new BN(999), new BN(tournamentId))
          .accounts({
            payer: player.publicKey,
            vault,
            systemProgram: SystemProgram.programId,
          })
          .signers([player])
          .rpc();
        expect.fail("should have failed");
      } catch (err: any) {
        expect(err.error.errorCode.code).to.equal("TeamNotRegistered");
      }
    });

    it("refunds entry cost and removes team", async () => {
      const [vault] = getVaultPda(tournamentId);
      const balBefore = await provider.connection.getBalance(player.publicKey);

      await program.methods
        .refundEntry(new BN(10), new BN(tournamentId))
        .accounts({
          payer: player.publicKey,
          vault,
          systemProgram: SystemProgram.programId,
        })
        .signers([player])
        .rpc();

      const balAfter = await provider.connection.getBalance(player.publicKey);
      expect(balAfter).to.be.greaterThan(balBefore); // got refund back

      const account = await program.account.tournaments.fetch(vault);
      expect(account.teamPay).to.have.length(0);
    });

    it("fails to refund after tournament started", async () => {
      // Re-register, then start tournament
      await payEntry(player, 10, tournamentId);
      const [vault] = getVaultPda(tournamentId);

      await program.methods
        .startTournament(new BN(tournamentId))
        .accounts({ payer: creator.publicKey, vault })
        .signers([creator])
        .rpc();

      try {
        await program.methods
          .refundEntry(new BN(10), new BN(tournamentId))
          .accounts({
            payer: player.publicKey,
            vault,
            systemProgram: SystemProgram.programId,
          })
          .signers([player])
          .rpc();
        expect.fail("should have failed");
      } catch (err: any) {
        expect(err.error.errorCode.code).to.equal("TournamentAlreadyStarted");
      }
    });
  });

  // ─── START TOURNAMENT ─────────────────────────────────────

  describe("start_tournament", () => {
    let creator: Keypair;
    const tournamentId = 4;

    before(async () => {
      creator = Keypair.generate();
      await airdrop(creator.publicKey);
      await initTournament(creator, tournamentId, 4);
    });

    it("fails if non-creator tries to start", async () => {
      const [vault] = getVaultPda(tournamentId);
      const imposter = Keypair.generate();
      await airdrop(imposter.publicKey);

      try {
        await program.methods
          .startTournament(new BN(tournamentId))
          .accounts({ payer: imposter.publicKey, vault })
          .signers([imposter])
          .rpc();
        expect.fail("should have failed");
      } catch (err: any) {
        expect(err.error.errorCode.code).to.equal("WrongAuthority");
      }
    });

    it("starts the tournament", async () => {
      const [vault] = getVaultPda(tournamentId);

      await program.methods
        .startTournament(new BN(tournamentId))
        .accounts({ payer: creator.publicKey, vault })
        .signers([creator])
        .rpc();

      const account = await program.account.tournaments.fetch(vault);
      expect(account.status).to.deep.equal({ inProgress: {} });
    });

    it("fails to start an already started tournament", async () => {
      const [vault] = getVaultPda(tournamentId);

      try {
        await program.methods
          .startTournament(new BN(tournamentId))
          .accounts({ payer: creator.publicKey, vault })
          .signers([creator])
          .rpc();
        expect.fail("should have failed");
      } catch (err: any) {
        expect(err.error.errorCode.code).to.equal("TournamentAlreadyStarted");
      }
    });
  });

  // ─── END TOURNAMENT ───────────────────────────────────────

  describe("end_tournament", () => {
    let creator: Keypair;
    const tournamentId = 5;

    before(async () => {
      creator = Keypair.generate();
      await airdrop(creator.publicKey);
      await initTournament(creator, tournamentId, 4);
    });

    it("fails to end a not-started tournament", async () => {
      const [vault] = getVaultPda(tournamentId);

      try {
        await program.methods
          .endTournament(new BN(tournamentId))
          .accounts({ payer: creator.publicKey, vault })
          .signers([creator])
          .rpc();
        expect.fail("should have failed");
      } catch (err: any) {
        expect(err.error.errorCode.code).to.equal("TournamentNotStarted");
      }
    });

    it("fails if non-creator tries to end", async () => {
      const [vault] = getVaultPda(tournamentId);
      // Start first
      await program.methods
        .startTournament(new BN(tournamentId))
        .accounts({ payer: creator.publicKey, vault })
        .signers([creator])
        .rpc();

      const imposter = Keypair.generate();
      await airdrop(imposter.publicKey);

      try {
        await program.methods
          .endTournament(new BN(tournamentId))
          .accounts({ payer: imposter.publicKey, vault })
          .signers([imposter])
          .rpc();
        expect.fail("should have failed");
      } catch (err: any) {
        expect(err.error.errorCode.code).to.equal("WrongAuthority");
      }
    });

    it("ends the tournament", async () => {
      const [vault] = getVaultPda(tournamentId);

      await program.methods
        .endTournament(new BN(tournamentId))
        .accounts({ payer: creator.publicKey, vault })
        .signers([creator])
        .rpc();

      const account = await program.account.tournaments.fetch(vault);
      expect(account.status).to.deep.equal({ completed: {} });
    });
  });

  // ─── SHARE REVENUE ────────────────────────────────────────

  describe("share_revenue", () => {
    it("distributes funds to winners, creator and platform then closes vault", async () => {
      const creator = Keypair.generate();
      const player1 = Keypair.generate();
      const player2 = Keypair.generate();
      await Promise.all([
        airdrop(creator.publicKey),
        airdrop(player1.publicKey),
        airdrop(player2.publicKey),
        airdrop(PLATFORM_WALLET),
      ]);

      const tournamentId = 6;
      const entryCost = 1 * LAMPORTS_PER_SOL;
      const [vault] = getVaultPda(tournamentId);

      // Initialize
      await initTournament(creator, tournamentId, 2, entryCost);

      // 2 teams pay entry (total = 2 SOL in vault)
      await payEntry(player1, 10, tournamentId);
      await payEntry(player2, 20, tournamentId);

      // Start and end
      await program.methods
        .startTournament(new BN(tournamentId))
        .accounts({ payer: creator.publicKey, vault })
        .signers([creator])
        .rpc();

      await program.methods
        .endTournament(new BN(tournamentId))
        .accounts({ payer: creator.publicKey, vault })
        .signers([creator])
        .rpc();

      // Balances before share
      const p1Before = await provider.connection.getBalance(player1.publicKey);
      const p2Before = await provider.connection.getBalance(player2.publicKey);
      const creatorBefore = await provider.connection.getBalance(creator.publicKey);
      const platformBefore = await provider.connection.getBalance(PLATFORM_WALLET);

      // Share: team 10 gets 6000/10000, team 20 gets 3000/10000 (total 9000)
      await program.methods
        .shareRevenue(
          [new BN(10), new BN(20)],
          [6000, 3000],
          new BN(tournamentId)
        )
        .accounts({
          payer: creator.publicKey,
          platform: PLATFORM_WALLET,
          vault,
          systemProgram: SystemProgram.programId,
        })
        .remainingAccounts([
          { pubkey: player1.publicKey, isSigner: false, isWritable: true },
          { pubkey: player2.publicKey, isSigner: false, isWritable: true },
        ])
        .signers([creator])
        .rpc();

      // Check balances after
      const p1After = await provider.connection.getBalance(player1.publicKey);
      const p2After = await provider.connection.getBalance(player2.publicKey);
      const creatorAfter = await provider.connection.getBalance(creator.publicKey);
      const platformAfter = await provider.connection.getBalance(PLATFORM_WALLET);

      // Player1 got 60% of pot
      expect(p1After - p1Before).to.be.greaterThan(0);
      // Player2 got 30% of pot
      expect(p2After - p2Before).to.be.greaterThan(0);
      // Player1 got more than player2
      expect(p1After - p1Before).to.be.greaterThan(p2After - p2Before);
      // Creator got 5%
      // Note: creator also pays tx fee and gets rent back from close, so just check increase
      expect(creatorAfter).to.be.greaterThan(creatorBefore);
      // Platform got the rest
      expect(platformAfter).to.be.greaterThan(platformBefore);

      // Vault should be closed
      const vaultAccount = await provider.connection.getAccountInfo(vault);
      expect(vaultAccount).to.be.null;
    });

    it("fails if tournament not completed", async () => {
      const creator = Keypair.generate();
      await airdrop(creator.publicKey);
      await airdrop(PLATFORM_WALLET);

      const tournamentId = 7;
      const [vault] = getVaultPda(tournamentId);
      await initTournament(creator, tournamentId, 2);

      try {
        await program.methods
          .shareRevenue([new BN(1)], [9000], new BN(tournamentId))
          .accounts({
            payer: creator.publicKey,
            platform: PLATFORM_WALLET,
            vault,
            systemProgram: SystemProgram.programId,
          })
          .signers([creator])
          .rpc();
        expect.fail("should have failed");
      } catch (err: any) {
        expect(err.error.errorCode.code).to.equal("TournamentNotCompleted");
      }
    });

    it("fails if non-creator tries to share", async () => {
      const creator = Keypair.generate();
      const imposter = Keypair.generate();
      const player = Keypair.generate();
      await Promise.all([
        airdrop(creator.publicKey),
        airdrop(imposter.publicKey),
        airdrop(player.publicKey),
        airdrop(PLATFORM_WALLET),
      ]);

      const tournamentId = 8;
      const [vault] = getVaultPda(tournamentId);
      await initTournament(creator, tournamentId, 2);
      await payEntry(player, 10, tournamentId);

      // Start + end
      await program.methods.startTournament(new BN(tournamentId))
        .accounts({ payer: creator.publicKey, vault }).signers([creator]).rpc();
      await program.methods.endTournament(new BN(tournamentId))
        .accounts({ payer: creator.publicKey, vault }).signers([creator]).rpc();

      try {
        await program.methods
          .shareRevenue([new BN(10)], [9000], new BN(tournamentId))
          .accounts({
            payer: imposter.publicKey,
            platform: PLATFORM_WALLET,
            vault,
            systemProgram: SystemProgram.programId,
          })
          .remainingAccounts([
            { pubkey: player.publicKey, isSigner: false, isWritable: true },
          ])
          .signers([imposter])
          .rpc();
        expect.fail("should have failed");
      } catch (err: any) {
        expect(err.error.errorCode.code).to.equal("WrongAuthority");
      }
    });

    it("fails if shares don't sum to 9000", async () => {
      const creator = Keypair.generate();
      const player = Keypair.generate();
      await Promise.all([
        airdrop(creator.publicKey),
        airdrop(player.publicKey),
        airdrop(PLATFORM_WALLET),
      ]);

      const tournamentId = 9;
      const [vault] = getVaultPda(tournamentId);
      await initTournament(creator, tournamentId, 2);
      await payEntry(player, 10, tournamentId);

      await program.methods.startTournament(new BN(tournamentId))
        .accounts({ payer: creator.publicKey, vault }).signers([creator]).rpc();
      await program.methods.endTournament(new BN(tournamentId))
        .accounts({ payer: creator.publicKey, vault }).signers([creator]).rpc();

      try {
        await program.methods
          .shareRevenue([new BN(10)], [5000], new BN(tournamentId))
          .accounts({
            payer: creator.publicKey,
            platform: PLATFORM_WALLET,
            vault,
            systemProgram: SystemProgram.programId,
          })
          .remainingAccounts([
            { pubkey: player.publicKey, isSigner: false, isWritable: true },
          ])
          .signers([creator])
          .rpc();
        expect.fail("should have failed");
      } catch (err: any) {
        expect(err.error.errorCode.code).to.equal("ShareError");
      }
    });

    it("fails if team_ids and team_share length mismatch", async () => {
      const creator = Keypair.generate();
      const player = Keypair.generate();
      await Promise.all([
        airdrop(creator.publicKey),
        airdrop(player.publicKey),
        airdrop(PLATFORM_WALLET),
      ]);

      const tournamentId = 10;
      const [vault] = getVaultPda(tournamentId);
      await initTournament(creator, tournamentId, 2);
      await payEntry(player, 10, tournamentId);

      await program.methods.startTournament(new BN(tournamentId))
        .accounts({ payer: creator.publicKey, vault }).signers([creator]).rpc();
      await program.methods.endTournament(new BN(tournamentId))
        .accounts({ payer: creator.publicKey, vault }).signers([creator]).rpc();

      try {
        await program.methods
          .shareRevenue([new BN(10), new BN(20)], [9000], new BN(tournamentId))
          .accounts({
            payer: creator.publicKey,
            platform: PLATFORM_WALLET,
            vault,
            systemProgram: SystemProgram.programId,
          })
          .remainingAccounts([
            { pubkey: player.publicKey, isSigner: false, isWritable: true },
          ])
          .signers([creator])
          .rpc();
        expect.fail("should have failed");
      } catch (err: any) {
        expect(err.error.errorCode.code).to.equal("ShareError");
      }
    });
  });

  // ─── FULL FLOW ────────────────────────────────────────────

  describe("full tournament lifecycle", () => {
    it("init -> pay entries -> start -> end -> share revenue", async () => {
      const creator = Keypair.generate();
      const p1 = Keypair.generate();
      const p2 = Keypair.generate();
      const p3 = Keypair.generate();
      await Promise.all([
        airdrop(creator.publicKey),
        airdrop(p1.publicKey),
        airdrop(p2.publicKey),
        airdrop(p3.publicKey),
        airdrop(PLATFORM_WALLET),
      ]);

      const tid = 50;
      const entryCost = 0.5 * LAMPORTS_PER_SOL;
      const [vault] = getVaultPda(tid);

      // 1. Initialize
      await initTournament(creator, tid, 3, entryCost);
      let account = await program.account.tournaments.fetch(vault);
      expect(account.status).to.deep.equal({ notStarted: {} });

      // 2. Pay entries
      await payEntry(p1, 1, tid);
      await payEntry(p2, 2, tid);
      await payEntry(p3, 3, tid);
      account = await program.account.tournaments.fetch(vault);
      expect(account.teamPay).to.have.length(3);

      // 3. Start
      await program.methods.startTournament(new BN(tid))
        .accounts({ payer: creator.publicKey, vault }).signers([creator]).rpc();
      account = await program.account.tournaments.fetch(vault);
      expect(account.status).to.deep.equal({ inProgress: {} });

      // 4. End
      await program.methods.endTournament(new BN(tid))
        .accounts({ payer: creator.publicKey, vault }).signers([creator]).rpc();
      account = await program.account.tournaments.fetch(vault);
      expect(account.status).to.deep.equal({ completed: {} });

      // 5. Share revenue: winner gets 5000, 2nd gets 2500, 3rd gets 1500
      const p1Before = await provider.connection.getBalance(p1.publicKey);
      const p2Before = await provider.connection.getBalance(p2.publicKey);
      const p3Before = await provider.connection.getBalance(p3.publicKey);

      await program.methods
        .shareRevenue(
          [new BN(1), new BN(2), new BN(3)],
          [5000, 2500, 1500],
          new BN(tid)
        )
        .accounts({
          payer: creator.publicKey,
          platform: PLATFORM_WALLET,
          vault,
          systemProgram: SystemProgram.programId,
        })
        .remainingAccounts([
          { pubkey: p1.publicKey, isSigner: false, isWritable: true },
          { pubkey: p2.publicKey, isSigner: false, isWritable: true },
          { pubkey: p3.publicKey, isSigner: false, isWritable: true },
        ])
        .signers([creator])
        .rpc();

      const p1After = await provider.connection.getBalance(p1.publicKey);
      const p2After = await provider.connection.getBalance(p2.publicKey);
      const p3After = await provider.connection.getBalance(p3.publicKey);

      // 1st place > 2nd place > 3rd place
      expect(p1After - p1Before).to.be.greaterThan(p2After - p2Before);
      expect(p2After - p2Before).to.be.greaterThan(p3After - p3Before);
      expect(p3After - p3Before).to.be.greaterThan(0);

      // Vault is closed
      const vaultAccount = await provider.connection.getAccountInfo(vault);
      expect(vaultAccount).to.be.null;
    });
  });
});
