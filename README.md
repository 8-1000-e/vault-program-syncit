# Vault Syncit

Solana program built with [Anchor](https://www.anchor-lang.com/) that manages tournament vaults. Handles entry payments, refunds, and prize distribution on-chain.

## Program ID

```
8PaMhmJWJEH5GwJjyvRD2CkfvKADLQQBguasHr9GjmET
```

## How it works

A **creator** initializes a tournament vault (PDA) with parameters like entry cost, max teams, and start time. Players pay to register their team. Once the tournament is over, the creator triggers the revenue distribution:

- **90%** split among winning teams (configurable per team)
- **5%** to the tournament creator
- **5%** to the platform

The vault account is closed after distribution, returning rent to the creator.

## Instructions

| Instruction | Description |
|---|---|
| `initialize` | Creates a tournament vault PDA with entry cost, max teams, start time |
| `pay_entry` | Registers a team and transfers the entry cost to the vault |
| `refund_entry` | Refunds entry cost to a team before the tournament starts |
| `start_tournament` | Sets tournament status to `InProgress` (creator only) |
| `end_tournament` | Sets tournament status to `Completed` (creator only) |
| `share_revenue` | Distributes funds to winners, creator, and platform, then closes the vault |

## Account structure

```
Tournaments (PDA: seeds = ["vault", tournament_id])
  - tournament_id: u64
  - creator: Pubkey
  - entry_cost: u64
  - start_t: u64
  - team: u64 (max teams)
  - winner_id: i64
  - vault_adress: Pubkey
  - status: NotStarted | InProgress | Completed
  - team_pay: Vec<TeamEntry> (max 250)

TeamEntry
  - team_id: u64
  - payer: Pubkey
```

## Tournament lifecycle

```
initialize --> pay_entry (x N) --> start_tournament --> end_tournament --> share_revenue
                  |
            refund_entry (before start only)
```

## Build

```bash
anchor build
```

## Test

```bash
anchor test
```

22 tests covering all instructions and error cases.

## Stack

- Solana
- Anchor 0.32.1
- Rust
- TypeScript (tests)
