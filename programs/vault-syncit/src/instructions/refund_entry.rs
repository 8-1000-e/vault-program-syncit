use anchor_lang::prelude::*;
use crate::state::*;
use crate::errors::ErrorCode;

pub fn handler(ctx: Context<RefundEntry>, team_id: u64, _tournament_id: u64) -> Result<()>
{
    require!(ctx.accounts.vault.status == TournamentsStatus::NotStarted, ErrorCode::TournamentAlreadyStarted);
    require!(ctx.accounts.vault.team_pay.iter().any(|e| e.team_id == team_id), ErrorCode::TeamNotRegistered);
    
    let entry = ctx.accounts.vault.team_pay.iter()
        .find(|e| e.team_id == team_id)
        .ok_or(ErrorCode::TeamNotRegistered)?;
    require!(entry.payer == ctx.accounts.payer.key(), ErrorCode::WrongAuthority);

    let vault = &ctx.accounts.vault.to_account_info();
    let payer = &ctx.accounts.payer.to_account_info();
    let amount = ctx.accounts.vault.entry_cost;

    **vault.try_borrow_mut_lamports()? -= amount;
    **payer.try_borrow_mut_lamports()? += amount;

    ctx.accounts.vault.team_pay.retain(|e| e.team_id != team_id);

    Ok(())
}

#[derive(Accounts)]
#[instruction(team_id: u64, _tournament_id: u64)]
pub struct RefundEntry<'info>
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
