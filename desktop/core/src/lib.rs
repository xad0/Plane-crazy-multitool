//! Calculations shared by every PC Multitool Desktop screen.
//!
//! This crate has no UI or third-party dependencies. The formulas mirror the
//! Go terminal app, so both applications give the same numbers.

pub mod crank;
pub mod dyno;
pub mod gear;
pub mod piston;
pub mod train;
pub mod wheel;
