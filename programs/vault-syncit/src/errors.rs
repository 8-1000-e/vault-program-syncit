use anchor_lang::prelude::*;

#[error_code]
pub enum ErrorCode
{
    #[msg("Tournament already started!")]
    TournamentAlreadyStarted,
    #[msg("Tournament is not started!")]
    TournamentNotStarted,
    #[msg("Team already registered!")]
    TeamAlreadyRegistered,
    #[msg("Team is not registered!")]
    TeamNotRegistered,
    #[msg("Tournament is full!")]
    TournamentFull,
    #[msg("You don't have the autority to do this action!")]
    WrongAuthority,
    #[msg("Tournament isn't over!")]
    TournamentNotCompleted,
    #[msg("ShareError!")]
    ShareError,
}
