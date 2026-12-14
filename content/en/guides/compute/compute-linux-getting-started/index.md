+++
aliases = []
authors = [ "luis" ]
categories = [ "Getting Started" ]
description = "A guide to getting started with Rhino.Compute on Linux"
keywords = [ "developer", "compute", "faq", "linux" ]
languages = []
sdk = [ "Compute" ]
title = "Getting Started with Rhino.Compute on Linux"
type = "guides"
weight = 10

[admin]
TODO = ""
picky_sisters = ""
state = ""

[included_in]
platforms = [ "Linux" ]
since = 0

[page_options]
byline = true
toc = true
toc_type = "single"
+++

## Prerequisites

- A system capable of running Ubuntu Server 24.04 or AmazonLinux 2023. The steps in this guide should also work for Debian 13. This system can exist locally as a docker container or a VM, or it can be set up in production environments that support Linux instances.
- A Core-Hour Billing Token. Please see the [Compute: Licensing & Billing](../core-hour-billing#setting-up-core-hour-billing) to get a token.

{{< call-out "warning" "Warning" >}}
Your core-hour billing token allows anyone with it to charge your team at will. Do **NOT** share this token with anyone.
{{< /call-out >}}

## Provision System

Rhino.Compute on Linux has been tested to run on Ubuntu Server 24.04 and AmazonLinux 2023. You can run these systems as virtual machines or in docker containers on macOS, Windows, or Linux.

We have also tested running Rhino.Compute on Linux on AWS EC2 and Azure instances.

### Containers (Docker)

Running rhino-compute in a container is a straightforward way of getting started, but is not recommended for production environments as docker containers lack the systemd service manager which enables the start of the rhino-compute service when the system reboots. At the time of writing, we are typically developing on Ubuntu 24.04 and ensuring that things work on AmazonLinux 2023. There has been no additional effort to ensure these instructions work on Debian 13, other than testing them on this base image.

1. Install Docker - You need either Docker Desktop (macOS, Windows, Linux Desktop) or Docker Engine (Linux, CLI)
    - Desktop: https://docs.docker.com/get-started/get-docker/
    - Engine: https://docs.docker.com/engine/install/ 
1. Start container

    ```bash
    docker run --rm -it -p 5000:5000 amazonlinux:2023 /bin/bash
    ```

    or 

    ```bash
    docker run --rm -it -p 5000:5000 ubuntu:noble /bin/bash 
    ```

    {{< call-out "note" "Flags" >}}

- `--rm`: remove the container after exit.
- `-it`: interactive terminal (stdin and stdout).
- `-p 5000:5000`: port mapping [Host Port:Container Port]. Please note, your host OS might already have certain ports reserved. For example, macOS reserves port 5000 for AirPlay. In this case, you should choose a different HOST port: `-p 5001:5000`
- `amazonlinux:2023` or `ubuntu:noble`: the base image for the container. ubuntu:noble = Ubuntu 24.04. debian:trixie = Debian 13
- `/bin/bash`: start bash shell
    {{< /call-out >}}

1. Continue to the setup section for your Linux distribution:

    - [Ubuntu](#ubuntu)
    - [AmazonLinux](#amazonlinux)


### VMs (Multipass, WSL, etc)

Running rhino-compute on a VM is a good way to test out how to run rhino-compute as a service, which is how it is meant to be run in production.

#### Multipass

Multipass can be used to run **Ubuntu** on macOS, Windows, and Linux host operating systems.

1. Download [Multipass](https://canonical.com/multipass)
2. Create an instance. The recommendation for a lightweight local VM is to provision an instance with 4 cpus, 8gb ram, and 10gb of storage. After launching, you can open a shell right from the multipass interface.
3. Make a note of the IP address of the instance you just created, as that will be necessary for connecting to Rhino.Compute running on this VM.
4. Continue to the [Ubuntu](#ubuntu) setup.

#### WSL2

The Windows Subsystem for Linux (WSL2) can be used to run **Ubuntu and AmazonLinux** on a Windows 10 or 11 host operating system.

{{< call-out "note" "Note" >}}
While it should be possible, we have yet to setup and test AmazonLinux on WSL2
{{< /call-out >}}

1. Install the default Ubuntu image:

    ```powershell
    wsl --install
    ```

1. Continue to the setup section for your Linux distribution:
    - [Ubuntu](#ubuntu)
    - [AmazonLinux](#amazonlinux)

### Production Environment (AWS, Azure, etc)

In production, Rhino.Compute runs as a service on a cloud instance. On any cloud the steps are the same: create an Ubuntu Server 24.04 or AmazonLinux 2023 instance, open only the ports you need, and follow the setup for your Linux distribution.

{{< call-out "warning" "Plain HTTP" >}}
Rhino.Compute serves plain HTTP on port 5000, and every request carries your `RHINO_COMPUTE_KEY`. Anyone who can read that traffic can use your server, and your core-hour billing pays for it. Open port 5000 only to the IP addresses of your own clients, or close it and use [HTTPS](#https) instead.
{{< /call-out >}}

Core-hour billing charges for every core of the instance while Rhino is running. Rhino starts with the first request and stops after an hour without requests. Pick an instance size that fits your work.

#### AWS EC2

TODO

#### Azure

TODO

#### Google Cloud

These steps use the [gcloud CLI](https://cloud.google.com/sdk/docs/install), signed in to the Google Cloud project you want to use.

1. Let your clients reach port 5000. Skip this step if you will only use [HTTPS](#https).

    ```bash
    gcloud compute firewall-rules create allow-rhino-compute \
      --allow=tcp:5000 \
      --source-ranges=<your-client-ip>/32 \
      --target-tags=rhino-compute
    ```

1. Create an instance:

    ```bash
    gcloud compute instances create rhino-compute \
      --zone=<zone> \
      --machine-type=e2-standard-4 \
      --image-project=ubuntu-os-cloud \
      --image-family=ubuntu-2404-lts-amd64 \
      --tags=rhino-compute
    ```

    {{< call-out "note" "Note" >}}
`e2-standard-4` has 4 cpus and 16gb ram. The default 10gb disk has about 3gb free after the setup. If you plan to keep logs or install packages, add `--boot-disk-size=20GB`.
    {{< /call-out >}}

1. Make a note of the external IP address of the instance, as that will be necessary for connecting to Rhino.Compute. The address changes if the instance stops. To keep it, reserve it as a static address:

    ```bash
    gcloud compute addresses create rhino-compute-ip \
      --addresses=<external-ip> \
      --region=<region>
    ```

1. Open a shell on the instance. SSH is already allowed on the default network:

    ```bash
    gcloud compute ssh rhino-compute --zone=<zone>
    ```

1. Continue to the [Ubuntu](#ubuntu) setup.

### Other

#### Raspberry Pi

We have tested running Rhino.Compute on a rpi 400 running Ubuntu. It is highly recommended to use the advanced settings in the [RPi imager](https://www.raspberrypi.com/software/) to add your wifi credentials and a ssh key so that your rpi can connect to the internet. https://ubuntu.com/tutorials/how-to-install-ubuntu-on-your-raspberry-pi#1-overview. After you complete this, you can follow the [Ubuntu](#ubuntu) setup.

## Setup

{{< call-out "warning" "Important" >}}
If you are on a VM or Production Environment, switch to root first: `sudo -s`
{{< /call-out >}}

### Ubuntu

1. Install dependencies:

    ```bash
    # dotnet
    wget https://dotnet.microsoft.com/download/dotnet/scripts/v1/dotnet-install.sh -O dotnet-install.sh
    chmod +x ./dotnet-install.sh
    ./dotnet-install.sh --version 10.0.102 --install-dir /usr/share/dotnet
    ```

1. Add mcneel-packages to package sources:

    ```bash
    # Import the GPG key
    wget -qO- https://mcneel-packages.s3.amazonaws.com/mcneel-packages.gpg.key | gpg --dearmor -o /usr/share/keyrings/mcneel-archive-keyring.gpg

    # Add repository
    echo "deb [signed-by=/usr/share/keyrings/mcneel-archive-keyring.gpg] https://mcneel-packages.s3.amazonaws.com/deb stable main" | tee /etc/apt/sources.list.d/mcneel.list
    ```

1. Install rhino-compute:

    ```bash
    apt update && apt install -y rhino-compute
    ```

1. Set the `RHINO_TOKEN` and the `RHINO_COMPUTE_KEY`:

    The `RHINO_TOKEN` is your [Core-Hour Billing](../core-hour-billing/#setting-up-core-hour-billing) token.
    The `RHINO_COMPUTE_KEY` is a key of your choosing. Use this key to authenticate clients calling this server.

    ```bash
    cp /etc/rhino-compute/environment.example /etc/rhino-compute/environment
    chown root:rhino-compute /etc/rhino-compute/environment
    chmod 640 /etc/rhino-compute/environment # only root and the rhino-compute service can read your token
    nano /etc/rhino-compute/environment

    # control + x, y, enter to save the file and exit nano
    ```

1. Optional: Install yak-cli to install 3rd party packages.

    ```bash
    apt install yak-cli
    ```

    {{< call-out "note" "Note" >}}
Expect that 3rd party plugins will not work at this time. Only packages that are marked "-any" (i.e. `package-0.0.0-\<some rhino version>\_any.yak`) will be installed, and only packages with Grasshopper add-ons will be loaded. We are actively working on expanding the support for loading 3rd party plugins on Rhino.Compute on Linux.
    {{< /call-out >}}

1. Continue to the [Run rhino-compute](#run-rhino-compute) section.

### AmazonLinux

1. Install dependencies:

    ```bash
    # dotnet
    wget https://dotnet.microsoft.com/download/dotnet/scripts/v1/dotnet-install.sh -O dotnet-install.sh
    chmod +x ./dotnet-install.sh
    ./dotnet-install.sh --version 10.0.102 --install-dir /usr/share/dotnet
    ```

    {{< call-out "note" "Note" >}}
Install additional dependencies if you are running AmazonLinux in a container:

`dnf install -y wget tar gzip nano findutils`
    {{< /call-out >}}

1. Add mcneel-packages to package sources

    ```bash
    wget -O /etc/yum.repos.d/mcneel.repo https://mcneel-packages.s3.amazonaws.com/rpm/repos/mcneel-amzn2023.repo
    ```

1. Install rhino-compute

    ```bash
    dnf install -y rhino-compute
    ```

1. Set the `RHINO_TOKEN` and the `RHINO_COMPUTE_KEY`

    The `RHINO_TOKEN` is your [Core-Hour Billing](../core-hour-billing/#setting-up-core-hour-billing) token.
    The `RHINO_COMPUTE_KEY` is a key of your choosing. Use this key to authenticate clients calling this server.

    ```bash
    cp /etc/rhino-compute/environment.example /etc/rhino-compute/environment
    chown root:rhino-compute /etc/rhino-compute/environment
    chmod 640 /etc/rhino-compute/environment # only root and the rhino-compute service can read your token
    nano /etc/rhino-compute/environment

    # control + x, y, enter to save the file and exit nano
    ```

1. *Optional:* Install yak-cli to install 3rd party packages.

    ```bash
    dnf install -y yak-cli
    ```

    {{< call-out "note" "Note" >}}
Expect that 3rd party plugins will not work at this time. Only packages that are marked "-any" (i.e. `package-0.0.0-\<some rhino version>\_any.yak`) will be installed, and only packages with Grasshopper add-ons will be loaded. We are actively working on expanding the support for loading 3rd party plugins on Rhino.Compute on Linux.
    {{< /call-out >}}

1. Continue to the [Run rhino-compute](#run-rhino-compute) section.

{{< call-out "note" "Note" >}}
If you are running AmazonLinux in a container, access on the container from the host with `http://localhost:5000` or whichever port you have set in [docker run](#containers-docker)
{{< /call-out >}}

## Run Rhino.Compute

{{< call-out "warning" "Important" >}}
If you had previously run the setup as root (`sudo -s`), please exit root now and return to the default user: `exit`.
{{< /call-out >}}

### VM or Production Environments

- Start the Rhino.Compute service

    ```bash
    sudo systemctl start rhino-compute
    ```

- Stop the Rhino.Compute service

    ```bash
    sudo systemctl stop rhino-compute
    ```

- Enable automatic startup of the Rhino.Compute service on system reboot

    ```bash
    sudo systemctl enable rhino-compute
    ```

- Check the status of the service

    ```bash
    sudo systemctl status rhino-compute
    ```

- Follow real-time logs

    ```bash
    sudo journalctl -u rhino-compute -f
    ```

- Check that Rhino.Compute answers. It replies `Healthy`, or `Api Key was not provided.` if the key is missing:

    ```bash
    curl -H "RhinoComputeKey: <your RHINO_COMPUTE_KEY>" http://localhost:5000/healthcheck
    ```

### HTTPS

To serve Rhino.Compute over HTTPS, put a reverse proxy in front of port 5000. [Caddy](https://caddyserver.com) is a simple choice, because it gets and renews the certificate by itself.

1. Point a domain name, for example `compute.example.com`, at the external IP address of your instance.
1. Open ports 80 and 443 to the internet. Caddy needs them to get the certificate. On Google Cloud:

    ```bash
    gcloud compute firewall-rules create allow-rhino-compute-https \
      --allow=tcp:80,tcp:443 \
      --target-tags=rhino-compute
    ```

1. Install Caddy with the [Caddy install guide](https://caddyserver.com/docs/install) for your Linux distribution.
1. Replace the contents of `/etc/caddy/Caddyfile` with:

    ```
    compute.example.com {
        reverse_proxy localhost:5000
    }
    ```

1. Reload Caddy:

    ```bash
    sudo systemctl reload caddy
    ```

1. In Hops, use `https://compute.example.com` as the server URL. Port 5000 no longer needs to be open to the internet. On Google Cloud, delete the rule that opened it:

    ```bash
    gcloud compute firewall-rules delete allow-rhino-compute
    ```

### Containers

```bash
rhino-compute-start
```

{{< call-out "note" "Log Location" >}}
Logs are written to `/var/log/rhino-compute` on the system running Rhino.Compute.
{{< /call-out >}}

## Solve a Grasshopper definition on Rhino.Compute

This section requires the Host computer to have Rhino 8 or Rhino WIP with Hops installed for Grasshopper. Grasshopper should have the IP of the VM or container, as well as the API Key, which is the same as the `RHINO_COMPUTE_KEY` set in the [Setup](#setup). It also helps to have a definition ready to pass to Hops.

1. Open Rhino 8 or WIP, open GH, and navigate to the Grasshopper Solver Settings.
1. In the text field under "Hops - Compute server URLs", enter in the IP and port of your Linux system
1. In the text field next to "API Key" enter the `RHINO_COMPUTE_KEY` you set in `/etc/rhino-compute/environment` during [Setup](#setup). Do **NOT** enter your Core-Hour Billing token (`RHINO_TOKEN`) here. It stays on the server and should never be shared.
1. Drag the Hops component onto the canvas and reference a definition. If you are following the logs in real-time, you should see your Linux system start to log events related to Rhino.Compute.
