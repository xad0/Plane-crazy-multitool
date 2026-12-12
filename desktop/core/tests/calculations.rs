use pc_multitool_core::{crank, dyno, gear, piston, wheel};

fn close(a: f64, b: f64) -> bool {
    (a - b).abs() < 1e-9
}

#[test]
fn gear_rejects_fewer_than_three_teeth() {
    assert!((0..3).all(|teeth| gear::calculate(teeth, None).is_none()));
}

#[test]
fn gear_automatic_and_manual_compressors() {
    let twelve = gear::calculate(12, None).unwrap();
    assert!(close(twelve.offset, 0.931_851_652_578_136_6));
    assert_eq!(twelve.compressors, 1);

    assert_eq!(gear::calculate(20, None).unwrap().compressors, 3);
    assert_eq!(gear::calculate(20, Some(0)).unwrap().compressors, 3);
    assert!(
        gear::calculate(20, Some(1))
            .unwrap()
            .needs_more_compressors()
    );
    assert!(!gear::calculate(20, None).unwrap().needs_more_compressors());
}

#[test]
fn gear_reference_is_bounded() {
    assert_eq!(gear::reference(4, 20, 200).len(), 17);
    assert_eq!(gear::reference(0, u32::MAX, 5).len(), 5);
    assert!(gear::reference(10, 4, 200).is_empty());
}

#[test]
fn crank_positions_by_layout() {
    assert_eq!(
        crank::calculate(crank::Layout::Inline, 6)
            .unwrap()
            .positions,
        6
    );
    let v = crank::calculate(crank::Layout::V, 5).unwrap();
    assert_eq!(v.positions, 3);
    assert_eq!(v.phases().collect::<Vec<_>>(), vec![0.0, 120.0, 240.0]);
    assert!(crank::calculate(crank::Layout::Boxer, 0).is_none());
}

#[test]
fn wheel_values() {
    assert!(wheel::calculate(1).is_none());
    let ten = wheel::calculate(10).unwrap();
    assert!(close(ten.angle_lock, 36.0));
    assert_eq!(ten.center_angle, Some(18.0));
    assert_eq!(ten.compressors, 2);
    assert!(close(ten.compressor_value, 0.078));
    assert_eq!(wheel::calculate(9).unwrap().center_angle, None);
}

#[test]
fn piston_length_and_invalid_input() {
    assert!(close(piston::length(1.0, 2, 3.106).unwrap(), 1.553));
    assert!(piston::length(-1.0, 2, 1.0).is_none());
    assert!(piston::length(1.0, 0, 1.0).is_none());
    assert!(piston::length(f64::NAN, 1, 1.0).is_none());
    assert!(piston::length(f64::MAX, 1, 2.0).is_none());
}

#[test]
fn dyno_samples_are_sorted_filtered_and_peaked() {
    let s = dyno::samples(&[(20.0, 5.0), (-1.0, 9.0), (10.0, 8.0), (f64::NAN, 1.0)]);
    assert_eq!(s.len(), 2);
    assert!(close(s[0].rpm, 38.4));
    assert!(close(s[0].bhp, 8.0 * 38.4 / 52.52));
    assert_eq!(dyno::peak(&s, |p| p.torque).unwrap().sps, 10.0);
    assert!(dyno::peak(&[], |p| p.bhp).is_none());
}

#[test]
fn curve_stays_inside_each_segment_and_hits_points() {
    let points = [(0.0, 0.0), (100.0, 12.0), (200.0, 4.0), (300.0, 20.0)];
    let curve = dyno::curve(&points, 100);
    for (index, segment) in points.windows(2).enumerate() {
        let (low, high) = (
            segment[0].1.min(segment[1].1),
            segment[0].1.max(segment[1].1),
        );
        let samples = &curve[index * 100..=(index + 1) * 100];
        assert!(
            samples
                .iter()
                .all(|p| p.1 >= low - 1e-9 && p.1 <= high + 1e-9)
        );
        assert!(close(samples[100].1, segment[1].1));
    }
}

#[test]
fn curve_falls_back_on_duplicate_x() {
    let points = [(0.0, 0.0), (100.0, 10.0), (100.0, 12.0)];
    assert_eq!(dyno::curve(&points, 10), points);
}

#[test]
fn small_gears_follow_their_formulas() {
    let small = gear::calculate_small(gear::SmallSize::Small, 10).unwrap();
    assert!(close(small.primary_angle, 54.0) && close(small.reflected_angle, 72.0));
    assert!(close(small.compression, 1.0));
    let micro = gear::calculate_small(gear::SmallSize::Micro, 10).unwrap();
    assert!(close(micro.compression, 0.5));
    assert!(gear::calculate_small(gear::SmallSize::Small, 11).is_none());
    assert!(gear::calculate_small(gear::SmallSize::Micro, 21).is_none());
    assert!(gear::calculate_small(gear::SmallSize::Micro, 2).is_none());
}
