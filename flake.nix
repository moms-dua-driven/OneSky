{
  description = "Claude Tabs dev shell";

  inputs.nixpkgs.url = "github:NixOS/nixpkgs/nixos-unstable";

  outputs = { self, nixpkgs }:
    let
      systems = [ "x86_64-linux" "aarch64-linux" ];
      forAllSystems = f: nixpkgs.lib.genAttrs systems (system: f nixpkgs.legacyPackages.${system});
    in
    {
      devShells = forAllSystems (pkgs: {
        default = pkgs.mkShell {
          packages = [ pkgs.nodejs_24 pkgs.electron ];
          shellHook = ''
            export ELECTRON_SKIP_BINARY_DOWNLOAD=1
            export ELECTRON_BIN="${pkgs.electron}/bin/electron"
          '';
        };
      });

      # On NixOS, run `nix build` once; if npmDepsHash mismatches, replace the empty hash
      # with the `got: sha256-...` printed by Nix.
      packages = forAllSystems (pkgs: {
        default = pkgs.buildNpmPackage {
          pname = "onesky-claude-tabs";
          version = "0.1.0";
          src = ./.;
          npmDepsHash = pkgs.lib.fakeHash;
          nodejs = pkgs.nodejs_24;
          env.ELECTRON_SKIP_BINARY_DOWNLOAD = "1";
          nativeBuildInputs = [ pkgs.makeWrapper ];
          buildPhase = ''
            runHook preBuild
            npm run build
            runHook postBuild
          '';
          installPhase = ''
            runHook preInstall
            mkdir -p $out/share/onesky $out/bin
            cp -r dist package.json $out/share/onesky/
            makeWrapper ${pkgs.electron}/bin/electron $out/bin/onesky \
              --add-flags $out/share/onesky
            runHook postInstall
          '';
        };
      });
    };
}
