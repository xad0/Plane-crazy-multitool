fn main() {
    let config = slint_build::CompilerConfiguration::new()
        .with_style("fluent-dark".into())
        // The font travels inside the program.
        .embed_resources(slint_build::EmbedResourcesKind::EmbedFiles);

    slint_build::compile_with_config("ui/app-window.slint", config)
        .expect("failed to compile PC Multitool Slint UI");
}
