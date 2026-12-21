terraform {
  required_version = ">= 1.11.0, < 2.0.0"

  required_providers {
    openstack = {
      source  = "terraform-provider-openstack/openstack"
      version = "~> 3.6.0"
    }
  }

  backend "local" {
    path = ".deploy/terraform.tfstate"
  }

  encryption {
    key_provider "pbkdf2" "pilot" {
      # OpenTofu 1.13 panics on file errors here. PBKDF2 rejects an empty passphrase.
      passphrase = try(trimspace(file(".deploy/state-passphrase")), "")
    }

    method "aes_gcm" "pilot" {
      keys = key_provider.pbkdf2.pilot
    }

    state {
      method   = method.aes_gcm.pilot
      enforced = true
    }

    plan {
      method   = method.aes_gcm.pilot
      enforced = true
    }
  }
}
