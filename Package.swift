// swift-tools-version: 6.0
import PackageDescription

let package = Package(
    name: "FinallyPDF",
    platforms: [.macOS("26.0")],
    targets: [
        // Platform-neutral logic (colour math, themes, reflow, data model). Foundation only.
        .target(name: "ReaderCore", path: "Sources/ReaderCore", swiftSettings: [.swiftLanguageMode(.v5)]),
        .executableTarget(
            name: "FinallyPDF",
            dependencies: ["ReaderCore"],
            path: "Sources/FinallyPDF",
            swiftSettings: [.swiftLanguageMode(.v5)]
        ),
        .testTarget(name: "ReaderCoreTests", dependencies: ["ReaderCore"], path: "Tests/ReaderCoreTests")
    ]
)
