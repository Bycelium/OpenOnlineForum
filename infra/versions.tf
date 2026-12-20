terraform {
  required_version = ">= 1.11.0, < 2.0.0"

  required_providers {
    openstack = {
      source  = "terraform-provider-openstack/openstack"
      version = "~> 3.4.0"
    }
  }

  backend "local" {}

  encryption {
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
