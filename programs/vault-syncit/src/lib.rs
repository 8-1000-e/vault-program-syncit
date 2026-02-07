use anchor_lang::prelude::*;

mod state;
mod instructions;
mod errors;

use instructions::*;

declare_id!("8PaMhmJWJEH5GwJjyvRD2CkfvKADLQQBguasHr9GjmET");

#[program]
pub mod vault_syncit {
    use super::*;

    pub fn initialize(ctx: Context<Initialize>, start_t: u64, team: u64, tournament_id: u64, entry_cost: u64) -> Result<()>
    {
        instructions::initialize::handler(ctx, start_t, team, tournament_id, entry_cost)
    }

    pub fn pay_entry(ctx: Context<PayEntry>, team_id: u64, tournament_id: u64) -> Result<()>
    {
        instructions::pay_entry::handler(ctx, team_id, tournament_id)
    }

    pub fn refund_entry(ctx: Context<RefundEntry>, team_id: u64, tournament_id: u64) -> Result<()>
    {
        instructions::refund_entry::handler(ctx, team_id, tournament_id)
    }

    pub fn start_tournament(ctx: Context<StartTournament>, tournament_id: u64) -> Result<()>
    {
        instructions::start_tournament::handler(ctx, tournament_id)
    }

    pub fn end_tournament(ctx: Context<EndTournament>, tournament_id: u64) -> Result<()>
    {
        instructions::end_tournament::handler(ctx, tournament_id)
    }
    
    pub fn share_revenue<'info>(ctx: Context<'_, '_, 'info, 'info, ShareRevenue<'info>>, team_ids: Vec<u64>, team_share: Vec<u32>, tournament_id: u64) -> Result<()>
    {
        instructions::share_revenue::handler(ctx, team_ids, team_share, tournament_id)
    }

}
