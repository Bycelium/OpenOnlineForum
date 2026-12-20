{
  description = "Development environment for Open Online Forums";

  inputs.nixpkgs.url = "github:NixOS/nixpkgs/nixos-unstable";

  outputs = { nixpkgs, ... }:
    let
      systems = [ "x86_64-linux" "aarch64-linux" "aarch64-darwin" ];
      forAllSystems = nixpkgs.lib.genAttrs systems;
    in
    {
      devShells = forAllSystems (system:
        let
          pkgs = nixpkgs.legacyPackages.${system};
        in
        {
          default = pkgs.mkShell {
            packages = [ pkgs.nodejs_24 pkgs.pnpm ];
          };
          infra = pkgs.mkShell {
            packages = with pkgs; [
              actionlint
              bash
              coreutils
              curl
              git
              gitleaks
              jq
              openssh
              openssl
              opentofu
              shellcheck
            ];
          };
        });
    };
}
