use anchor_lang::prelude::*;
use crate::state::*;
use crate::errors::ErrorCode;

pub fn handler(ctx: Context<StartTournament>, _tournament_id: u64) -> Result<()>
{
    require!(ctx.accounts.vault.status == TournamentsStatus::NotStarted, ErrorCode::TournamentAlreadyStarted);
    require!(ctx.accounts.vault.creator == ctx.accounts.payer.key(), ErrorCode::WrongAuthority);

    ctx.accounts.vault.status = TournamentsStatus::InProgress;
    Ok(())
}

#[derive(Accounts)]
#[instruction(_tournament_id: u64)]
pub struct StartTournament<'info>
{
    #[account(mut)]
    pub payer: Signer<'info>,

    #[account(
        mut,
        seeds = [b"vault", &_tournament_id.to_le_bytes()],
        bump
    )]
    pub vault: Account<'info, Tournaments>,
}
