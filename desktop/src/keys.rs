//! Keyboard shortcuts. Physical keys are used, so they work on every layout.

use slint::ComponentHandle;
use slint::winit_030::winit::keyboard::KeyCode;

use crate::{AppWindow, Store};

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Action {
    Tool(i32),
    Home,
    EditHome,
    Tools,
    Builds,
    Settings,
    Search,
    Mini,
    Back,
    Lock,
}

/// `ctrl` is true when Control is held without Alt.
pub fn action(code: KeyCode, ctrl: bool) -> Option<Action> {
    if code == KeyCode::Escape {
        return Some(Action::Back);
    }
    if !ctrl {
        return None;
    }
    Some(match code {
        KeyCode::Digit1 => Action::Tool(0),
        KeyCode::Digit2 => Action::Tool(1),
        KeyCode::Digit3 => Action::Tool(2),
        KeyCode::Digit4 => Action::Tool(3),
        KeyCode::Digit5 => Action::Tool(4),
        KeyCode::Digit6 => Action::Tool(5),
        KeyCode::Digit7 => Action::Tool(6),
        KeyCode::Digit0 | KeyCode::KeyH => Action::Home,
        KeyCode::KeyE => Action::EditHome,
        KeyCode::KeyT => Action::Tools,
        KeyCode::KeyB => Action::Builds,
        KeyCode::Comma => Action::Settings,
        KeyCode::KeyK => Action::Search,
        KeyCode::KeyM => Action::Mini,
        KeyCode::KeyL => Action::Lock,
        _ => return None,
    })
}

pub fn run(ui: &AppWindow, action: Action) {
    let store = ui.global::<Store>();
    if action == Action::Mini {
        store.invoke_set_mini(!store.get_mini());
        return;
    }
    // The picture on screen sees the count change and locks or unlocks itself.
    if action == Action::Lock {
        store.set_lock_presses(store.get_lock_presses().wrapping_add(1));
        return;
    }
    if store.get_mini() {
        match action {
            Action::Tool(tool) => store.set_mini_tool(tool),
            Action::Back => store.invoke_set_mini(false),
            _ => {}
        }
        return;
    }
    let (screen, editing) = match action {
        Action::Tool(tool) => {
            store.set_solo(tool);
            (1, false)
        }
        Action::Home | Action::Back => (0, false),
        Action::EditHome => (0, true),
        Action::Tools => (4, false),
        Action::Builds => (3, false),
        Action::Settings => (2, false),
        Action::Search => {
            ui.invoke_focus_search();
            return;
        }
        Action::Mini | Action::Lock => return,
    };
    store.set_editing(editing);
    store.set_screen(screen);
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn plain_typing_is_left_alone() {
        assert_eq!(action(KeyCode::Digit1, false), None);
        assert_eq!(action(KeyCode::KeyH, false), None);
        assert_eq!(action(KeyCode::KeyL, false), None);
        assert_eq!(action(KeyCode::KeyL, true), Some(Action::Lock));
        assert_eq!(action(KeyCode::KeyC, true), None);
        assert_eq!(action(KeyCode::KeyV, true), None);
        assert_eq!(action(KeyCode::Digit7, true), Some(Action::Tool(6)));
        assert_eq!(action(KeyCode::Escape, false), Some(Action::Back));
    }
}
