use anchor_lang::prelude::*;
use crate::state::*;
use crate::errors::ErrorCode;

const PLATFORM_WALLET: Pubkey = pubkey!("69TwH2GJiBSA8Eo3DunPGsXGWjNFY267zRrpHptYWCuC");

pub fn handler<'info>(ctx: Context<'_, '_, 'info, 'info, ShareRevenue<'info>>, team_ids: Vec<u64>, team_share: Vec<u32>, _tournament_id: u64) -> Result<()>
{
    require!(ctx.accounts.vault.creator == ctx.accounts.payer.key(), ErrorCode::WrongAuthority);
    require!(ctx.accounts.vault.status == TournamentsStatus::Completed, ErrorCode::TournamentNotCompleted);
    require!(team_ids.len() == team_share.len(), ErrorCode::ShareError);
    require!(team_share.iter().sum::<u32>() == 9000, ErrorCode::ShareError);
    require!(team_ids.iter().all(|id| ctx.accounts.vault.team_pay.iter().any(|e| e.team_id == *id)),ErrorCode::ShareError);

    let vault_info = ctx.accounts.vault.to_account_info();
    let rent = Rent::get()?.minimum_balance(vault_info.data_len());
    let total_balance = vault_info.lamports().saturating_sub(rent);

    //split for winning team
    for (id, share) in team_ids.iter().zip(team_share.iter())
    {
        let entry = ctx.accounts.vault.team_pay.iter()
            .find(|e| e.team_id == *id)
            .ok_or(ErrorCode::ShareError)?;

        let recipient = ctx.remaining_accounts.iter()
            .find(|a| a.key() == entry.payer)
            .ok_or(ErrorCode::ShareError)?;

        let amount = total_balance * (*share as u64) / 10000;

        **vault_info.try_borrow_mut_lamports()? -= amount;
        **recipient.try_borrow_mut_lamports()? += amount;
    }

    //split for creator
    let creator_amount = total_balance * 500 / 10000;
    **vault_info.try_borrow_mut_lamports()? -= creator_amount;
    **ctx.accounts.payer.to_account_info().try_borrow_mut_lamports()? += creator_amount;

    // split for platform (takes whatever is left minus rent, close = payer handles the rent)
    let remaining = vault_info.lamports();
    let rent = Rent::get()?.minimum_balance(vault_info.data_len());
    let platform_amount = remaining.saturating_sub(rent);
    **vault_info.try_borrow_mut_lamports()? -= platform_amount;
    **ctx.accounts.platform.to_account_info().try_borrow_mut_lamports()? += platform_amount;

    Ok(())
}


#[derive(Accounts)]
#[instruction(team_ids: Vec<u64>, team_share: Vec<u32>, _tournament_id: u64)]
pub struct ShareRevenue<'info>
{
    #[account(mut)]
    pub payer: Signer<'info>,


    /// CHECK: PLATFORM_WALLET constant
    #[account(mut, constraint = platform.key() == PLATFORM_WALLET)]
    pub platform: UncheckedAccount<'info>,

    #[account(
        mut,
        close = payer,
        seeds = [b"vault", &_tournament_id.to_le_bytes()],
        bump
    )]
    pub vault: Account<'info, Tournaments>,

    pub system_program: Program<'info, System>
}
