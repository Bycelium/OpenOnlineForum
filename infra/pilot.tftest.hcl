mock_provider "openstack" {
  mock_data "openstack_images_image_v2" {
    defaults = {
      id = "11111111-1111-4111-8111-111111111111"
    }
  }
}

variables {
  ssh_public_key = "ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIPUBLICKEYFOROFFLINETESTONLY pilot-test"
  ssh_admin_cidr = "198.51.100.10/32"
}

run "plans_a_single_pilot_server" {
  command = plan

  assert {
    condition = (
      data.openstack_images_image_v2.ubuntu.name == "Ubuntu 24.04" &&
      data.openstack_images_image_v2.ubuntu.visibility == "public" &&
      data.openstack_images_image_v2.ubuntu.most_recent &&
      openstack_compute_instance_v2.pilot.image_id == "11111111-1111-4111-8111-111111111111" &&
      length(openstack_compute_instance_v2.pilot.block_device) == 0
    )
    error_message = "The pilot should boot directly from the latest public Ubuntu 24.04 image."
  }

  assert {
    condition = (
      openstack_compute_instance_v2.pilot.flavor_name == "d2-2" &&
      openstack_compute_instance_v2.pilot.key_pair == "open-online-forums-pilot" &&
      openstack_compute_instance_v2.pilot.network[0].name == "Ext-Net" &&
      openstack_compute_instance_v2.pilot.metadata["ovh-monthly-instance"] == "1"
    )
    error_message = "The pilot should use the Discovery flavor, existing SSH key pair, public network, and monthly billing."
  }

  assert {
    condition = (
      strcontains(openstack_compute_instance_v2.pilot.user_data, "nft -f /etc/nftables.conf") &&
      strcontains(openstack_compute_instance_v2.pilot.user_data, "systemctl enable --now nftables.service") &&
      strcontains(local.pilot_firewall, "type filter hook prerouting priority mangle; policy drop;") &&
      strcontains(local.pilot_firewall, "tcp dport { 80, 443 } accept") &&
      strcontains(local.pilot_firewall, "ip saddr 198.51.100.10/32 tcp dport 22 accept")
    )
    error_message = "The pilot should load a default-drop firewall in the guest, allow web traffic, and restrict SSH to the operator's IPv4 CIDR."
  }
}

run "rejects_public_ssh" {
  command = plan

  variables {
    ssh_admin_cidr = "0.0.0.0/0"
  }

  expect_failures = [var.ssh_admin_cidr]
}
