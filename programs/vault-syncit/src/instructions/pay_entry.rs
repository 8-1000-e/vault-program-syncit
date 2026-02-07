use anchor_lang::prelude::*;
use crate::state::*;
use crate::errors::ErrorCode;

pub fn handler(ctx: Context<PayEntry>, team_id: u64, _tournament_id: u64) -> Result<()>
{
    require!(ctx.accounts.vault.status == TournamentsStatus::NotStarted, ErrorCode::TournamentAlreadyStarted);
    require!(!ctx.accounts.vault.team_pay.iter().any(|e| e.team_id == team_id), ErrorCode::TeamAlreadyRegistered);
    require!(ctx.accounts.vault.team_pay.len() < ctx.accounts.vault.team as usize, ErrorCode::TournamentFull);

    let cpi_context = CpiContext::new(
        ctx.accounts.system_program.to_account_info(),
        anchor_lang::system_program::Transfer {
            from: ctx.accounts.payer.to_account_info(),
            to: ctx.accounts.vault.to_account_info()
        }
    );

    anchor_lang::system_program::transfer(cpi_context, ctx.accounts.vault.entry_cost)?;
    ctx.accounts.vault.team_pay.push(TeamEntry{
        team_id,
        payer: ctx.accounts.payer.key()
        });

    Ok(())
}

#[derive(Accounts)]
#[instruction(team_id: u64, _tournament_id: u64)]
pub struct PayEntry<'info>
{
    #[account(mut)]
    pub payer: Signer<'info>,

    #[account(
        mut,
        seeds = [b"vault", &_tournament_id.to_le_bytes()],
        bump
    )]
    pub vault: Account<'info, Tournaments>,

    pub system_program: Program<'info, System>
}
