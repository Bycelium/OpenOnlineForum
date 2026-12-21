provider "openstack" {
  auth_url    = "https://auth.cloud.ovh.net/v3/"
  domain_name = "default"
}

variable "flavor_name" {
  description = "Discovery instance size."
  type        = string
  default     = "d2-2"
  nullable    = false

  validation {
    condition     = contains(["d2-2", "d2-4", "d2-8"], var.flavor_name)
    error_message = "Use a Discovery flavor: d2-2, d2-4, or d2-8."
  }
}

variable "ssh_public_key" {
  description = "An existing OpenSSH public key for the Ubuntu operator account."
  type        = string
  nullable    = false

  validation {
    condition     = can(regex("^(ssh-ed25519|ssh-rsa|ecdsa-sha2-nistp(256|384|521)) +[A-Za-z0-9+/]+={0,2}( [^\r\n]*)?$", trimspace(var.ssh_public_key)))
    error_message = "Supply one OpenSSH public key line."
  }
}

variable "ssh_admin_cidr" {
  description = "IPv4 CIDR allowed to use SSH, typically the operator's public IP with /32."
  type        = string
  nullable    = false

  validation {
    condition     = try(cidrnetmask(var.ssh_admin_cidr) != "0.0.0.0", false)
    error_message = "SSH requires a valid IPv4 CIDR with a prefix length greater than zero."
  }
}

data "openstack_images_image_v2" "ubuntu" {
  name        = "Ubuntu 24.04"
  visibility  = "public"
  most_recent = true
}

locals {
  pilot_firewall = templatefile("${path.module}/firewall.nft.tftpl", {
    ssh_admin_cidr = var.ssh_admin_cidr
  })

  pilot_firewall_init = <<-SH
    printf '%s' "$1" > /etc/nftables.conf
    # Disable the stock stop command that flushes other services' tables.
    install -d /etc/systemd/system/nftables.service.d
    printf '%s\n' '[Service]' 'ExecStop=' > /etc/systemd/system/nftables.service.d/preserve-rules.conf
    nft -f /etc/nftables.conf
    systemctl enable --now nftables.service
  SH
}

resource "openstack_compute_keypair_v2" "pilot" {
  name       = "open-online-forums-pilot"
  public_key = trimspace(var.ssh_public_key)
}

resource "openstack_compute_instance_v2" "pilot" {
  name        = "open-online-forums-pilot"
  flavor_name = var.flavor_name
  key_pair    = openstack_compute_keypair_v2.pilot.name

  user_data = "#cloud-config\n${yamlencode({
    ssh_pwauth = false
    bootcmd = [[
      "cloud-init-per", "once", "oof-firewall", "sh", "-ec",
      local.pilot_firewall_init, "oof-firewall", local.pilot_firewall
    ]]
  })}"

  metadata = {
    "ovh-monthly-instance" = "1"
  }

  block_device {
    boot_index            = 0
    uuid                  = data.openstack_images_image_v2.ubuntu.id
    source_type           = "image"
    destination_type      = "local"
    delete_on_termination = true
  }

  network {
    name = "Ext-Net"
  }

  lifecycle {
    prevent_destroy = true
    ignore_changes  = [block_device[0].uuid, user_data]
  }
}

output "public_ipv4" {
  description = "The pilot's Basic public IPv4 address on Ext-Net."
  value       = openstack_compute_instance_v2.pilot.network[0].fixed_ip_v4
}
