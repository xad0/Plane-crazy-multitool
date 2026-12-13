fn main() {
    let config = slint_build::CompilerConfiguration::new()
        .with_style("fluent-dark".into())
        // The font travels inside the program.
        .embed_resources(slint_build::EmbedResourcesKind::EmbedFiles);

    slint_build::compile_with_config("ui/app-window.slint", config)
        .expect("failed to compile PC Multitool Slint UI");

    // The icon Windows shows for the .exe itself.
    println!("cargo:rerun-if-changed=ui/icon.ico");
    if std::env::var("CARGO_CFG_TARGET_OS").is_ok_and(|os| os == "windows") {
        winresource::WindowsResource::new()
            .set_icon("ui/icon.ico")
            .compile()
            .expect("failed to embed the Windows icon");
    }
}
