provider "openstack" {
  auth_url    = "https://auth.cloud.ovh.net/v3/"
  domain_name = "default"
}

variable "image_id" {
  description = "Region-specific ID of OVHcloud's Ubuntu 24.04 amd64 image."
  type        = string
  nullable    = false

  validation {
    condition     = can(regex("^[0-9a-fA-F]{8}(-[0-9a-fA-F]{4}){3}-[0-9a-fA-F]{12}$", var.image_id))
    error_message = "Use the Ubuntu 24.04 amd64 image UUID from the selected region."
  }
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

resource "openstack_compute_keypair_v2" "pilot" {
  name       = "open-online-forums-pilot"
  public_key = trimspace(var.ssh_public_key)
}

resource "openstack_networking_secgroup_v2" "pilot" {
  name = "open-online-forums-pilot"
}

resource "openstack_networking_secgroup_rule_v2" "ingress" {
  for_each = {
    ssh   = { port = 22, cidr = var.ssh_admin_cidr }
    http  = { port = 80, cidr = "0.0.0.0/0" }
    https = { port = 443, cidr = "0.0.0.0/0" }
  }

  direction         = "ingress"
  ethertype         = "IPv4"
  protocol          = "tcp"
  port_range_min    = each.value.port
  port_range_max    = each.value.port
  remote_ip_prefix  = each.value.cidr
  security_group_id = openstack_networking_secgroup_v2.pilot.id
}

resource "openstack_compute_instance_v2" "pilot" {
  name            = "open-online-forums-pilot"
  flavor_name     = var.flavor_name
  key_pair        = openstack_compute_keypair_v2.pilot.name
  security_groups = [openstack_networking_secgroup_v2.pilot.name]

  metadata = {
    "ovh-monthly-instance" = "1"
  }

  block_device {
    boot_index            = 0
    uuid                  = var.image_id
    source_type           = "image"
    destination_type      = "local"
    delete_on_termination = true
  }

  network {
    name = "Ext-Net"
  }

  lifecycle {
    prevent_destroy = true
  }
}

output "public_ipv4" {
  description = "The pilot's Basic public IPv4 address on Ext-Net."
  value       = openstack_compute_instance_v2.pilot.network[0].fixed_ip_v4
}
