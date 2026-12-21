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
      openstack_compute_instance_v2.pilot.block_device[0].uuid == "11111111-1111-4111-8111-111111111111"
    )
    error_message = "The pilot should boot from the latest public Ubuntu 24.04 image."
  }

  assert {
    condition = (
      openstack_compute_instance_v2.pilot.flavor_name == "d2-2" &&
      openstack_compute_instance_v2.pilot.network[0].name == "Ext-Net" &&
      openstack_compute_instance_v2.pilot.metadata["ovh-monthly-instance"] == "1" &&
      toset(openstack_compute_instance_v2.pilot.security_groups) == toset([openstack_networking_secgroup_v2.pilot.name])
    )
    error_message = "The pilot should use the Discovery flavor, public network, monthly billing, and its dedicated firewall."
  }

  assert {
    condition = (
      openstack_networking_secgroup_rule_v2.ingress["ssh"].port_range_min == 22 &&
      openstack_networking_secgroup_rule_v2.ingress["ssh"].remote_ip_prefix == "198.51.100.10/32" &&
      openstack_networking_secgroup_rule_v2.ingress["http"].port_range_min == 80 &&
      openstack_networking_secgroup_rule_v2.ingress["https"].port_range_min == 443
    )
    error_message = "The pilot firewall should allow web traffic and restrict SSH to the operator's CIDR."
  }
}

run "rejects_public_ssh" {
  command = plan

  variables {
    ssh_admin_cidr = "0.0.0.0/0"
  }

  expect_failures = [var.ssh_admin_cidr]
}
