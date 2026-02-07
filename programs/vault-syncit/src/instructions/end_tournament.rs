use anchor_lang::prelude::*;
use crate::state::*;
use crate::errors::ErrorCode;

pub fn handler(ctx: Context<EndTournament>, _tournament_id: u64) -> Result<()>
{
    require!(ctx.accounts.vault.status == TournamentsStatus::InProgress, ErrorCode::TournamentNotStarted);
    require!(ctx.accounts.vault.creator == ctx.accounts.payer.key(), ErrorCode::WrongAuthority);

    ctx.accounts.vault.status = TournamentsStatus::Completed;
    Ok(())
}

#[derive(Accounts)]
#[instruction(_tournament_id: u64)]
pub struct EndTournament<'info>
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
