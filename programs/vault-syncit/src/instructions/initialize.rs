use anchor_lang::prelude::*;
use crate::state::*;

pub fn handler(ctx: Context<Initialize>, start_t: u64, team: u64, tournament_id: u64, entry_cost: u64) -> Result<()>
{
    ctx.accounts.vault.tournament_id = tournament_id;
    ctx.accounts.vault.creator = ctx.accounts.payer.key();
    ctx.accounts.vault.entry_cost = entry_cost;
    ctx.accounts.vault.start_t = start_t;
    ctx.accounts.vault.team = team;
    ctx.accounts.vault.winner_id = -1;
    ctx.accounts.vault.vault_adress = ctx.accounts.vault.key();
    ctx.accounts.vault.status = TournamentsStatus::NotStarted;
    ctx.accounts.vault.team_pay = Vec::new();
    Ok(())
}

#[derive(Accounts)]
#[instruction(start_t: u64, team: u64, tournament_id: u64)]
pub struct Initialize<'info>
{
    #[account(mut)]
    pub payer: Signer<'info>,

    #[account(
        init,
        payer = payer,
        space = 8 + Tournaments::INIT_SPACE,
        seeds = [b"vault" as &[u8], &tournament_id.to_le_bytes()],
        bump
    )]
    pub vault: Account<'info, Tournaments>,

    pub system_program: Program<'info, System>
}
