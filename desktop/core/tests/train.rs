use pc_multitool_core::{gear, train};

#[test]
fn radius_matches_the_gear_offset() {
    for teeth in 3..200 {
        let offset = gear::calculate(teeth, None).unwrap().offset;
        assert!((train::radius(teeth).unwrap() - 1.0 - offset).abs() < 1e-9);
    }
}

#[test]
fn ratios_multiply_and_reject_zero() {
    assert_eq!(train::ratio(&[(10, 20), (10, 30)]), Some(6.0));
    assert_eq!(train::ratio(&[(0, 20)]), None);
    assert_eq!(train::ratio(&[]), None);
}

#[test]
fn suggestions_are_exact_and_small_first() {
    assert_eq!(train::suggest(1.5, 8, 40, 3)[0], (8, 12, 1.5));
    assert!(train::suggest(-1.0, 8, 40, 3).is_empty());
}

#[test]
fn offset_reverses_to_teeth() {
    let offset = gear::calculate(24, None).unwrap().offset;
    assert_eq!(train::teeth_for_offset(offset).unwrap().teeth, 24);
}

#[test]
fn small_gears_and_a_chosen_driver() {
    assert_eq!(train::suggest(1.5, 4, 60, 1)[0], (4, 6, 1.5));
    assert_eq!(train::driven_for(10, 1.5, 4, 200, 1)[0], (10, 15, 1.5));
    assert_eq!(train::driven_for(4, 0.5, 4, 200, 1)[0].1, 4);
    assert!(train::driven_for(0, 1.5, 4, 200, 1).is_empty());
}
