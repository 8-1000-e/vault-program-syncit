use anchor_lang::prelude::*;

#[account]
#[derive(InitSpace)]
pub struct Tournaments
{
    pub tournament_id: u64,
    pub creator: Pubkey,
    pub entry_cost: u64,
    pub start_t:    u64,
    pub team:   u64,
    pub winner_id:   i64,
    pub vault_adress:   Pubkey,
    pub status: TournamentsStatus,
    #[max_len(250)]
    pub team_pay: Vec<TeamEntry>
}

#[derive(AnchorSerialize, AnchorDeserialize, Clone, InitSpace)]
pub struct TeamEntry
{
    pub team_id: u64,
    pub payer: Pubkey,
}

#[derive(AnchorSerialize, AnchorDeserialize, Clone, InitSpace, PartialEq)]
pub enum TournamentsStatus
{
    NotStarted,
    InProgress,
    Completed
}
