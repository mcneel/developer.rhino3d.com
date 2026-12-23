+++
# BEFORE PUBLISHING: confirm or do each item, then delete its line.
# These comments are not output to the web page.
#
# CONFIRM
# [ ] The tab name. In Rhino 9.3 the tab is "Connections". RH-101792 asks to rename
#     it "Rhino MCP Server". Update the page if the name changes.
# [ ] "External agents" heading. RH-101792 also asks for "apps". Update if it changes.
# [ ] Config file locations in the table: read from the 9.3 source
#     (McpClientConfigInstaller.ai.cs), not tested on each app.
# [ ] Whether an app needs a restart after Add. The page says it may.
# [ ] Advanced option names. The table uses the names from a screenshot of a current
#     build: "Rhino version to start", "Startup wait (seconds)", "Tool wait (seconds)",
#     "Rhino 8 path", "Rhino 9 path". The rhino-9.3 branch source has different names:
#     "Default version", "Startup timeout (s)", "Tool call timeout (s)", "Rhino 9/WIP
#     path". Confirm which names ship in 9.3.
# [ ] Advanced: "click Remove and then Add" after changing an option is an assumption.
# [ ] Claude Desktop is not in the list in 9.3. The page sends readers to the
#     connector guide. Confirm that is still the right route for Rhino 9.
#
# TO DO
# [ ] Terminology depends on RH-101792. The page title, "Rhino MCP Server
#     Connections", uses "connections" on purpose for now. When that issue is
#     decided, revisit the title and the words "connection", "Connections" and
#     "External agents" on this page, and match the rhino3d.com AI connections guide.
# [ ] Claude Desktop and Gemini CLI depend on RH-101793, which asks for both to be
#     added to the list on the tab. If it is fixed, add them to the application
#     table on this page, and on the Getting Started page (../overview/) move them
#     from "These two have their own setup" into the main list.
# [ ] Add a screenshot of the tab.
# [ ] The other Getting Started pages still describe the older MCPConnect command,
#     which printed a command or showed an mcp.json tab. Update them for 9.3.
aliases = []
authors = [ "scottd" ]
categories = [ "Getting Started" ]
description = "Start the Rhino MCP server and add Rhino to outside AI applications from the Rhino 9.3 options."
keywords = [ "developer", "ai", "rhinomcp", "mcp", "server", "connections", "setup" ]
languages = []
sdk = [ "AI" ]
title = "Rhino MCP Server Connections"
type = "guides"
weight = 8
short_description = "Start the Rhino MCP server and add Rhino to outside AI applications."
thumbnail = ""
tags = ["rhino", "ai", "rhinomcp", "mcp"]

[admin]
TODO = "Confirm before publishing. See the checklist in the comments at the top of this file."
origin = ""
picky_sisters = ""
state = "In Progress"

[included_in]
platforms = [ "Windows", "Mac" ]
since = 9

[page_options]
byline = false
toc = true
toc_type = "single"
block_webcrawlers = true
modern_style = true
modern_hero = true

[modern]
eyebrow = "Rhino MCP · Getting Started"
lead = "Start the Rhino MCP server, and add Rhino to the AI applications on your computer."
hero_image = ""
meta = ["5 min", "Rhino 9.3 for Windows / Mac", "Beginner"]
+++

The Rhino MCP server lets an AI application outside Rhino control Rhino and Grasshopper. This guide covers the settings for it in Rhino 9.3 and later.

To find the settings, go to **Tools > Options > AI** and select the **Connections** tab, or run the `MCPConnect` command.

{{< call-out note "Two directions" >}}
This tab connects outside AI applications to Rhino. To connect the AI panel inside Rhino to an AI model, see [Advanced AI Connections and Permissions](https://www.rhino3d.com/docs/guides/ai/connections-permissions/).
{{< /call-out >}}

## Determine whether your application can connect

The Rhino MCP server runs on your own computer. Whether an AI can use it depends on where the AI runs. An AI application on your computer can connect to MCP servers there. An AI that runs in the cloud normally cannot.

- **An application installed on your computer:** yes. This includes terminal applications such as Claude Code and Codex, desktop applications such as LM Studio, and code editors such as VS Code.
- **A local model:** yes, through the application that runs it, such as LM Studio.
- **An AI you only use in a web browser, or a cloud API:** normally no. An AI that runs in the cloud, such as a chat website or a company chat portal, does not normally connect to MCP servers on your own computer.

{{< call-out note "Not sure? Ask your AI" >}}
If you cannot tell, ask the AI you already use: "Can you run a local MCP server on my computer?" Then confirm the answer with your administrator. An AI is not always right about its own setup.
{{< /call-out >}}

## Rhino MCP server

The first section shows whether the server is running.

- **Not running:** click **Start**. A document must be open.
- **Running on port ... for ...:** the server is running for the named document. Click **Stop** to turn it off.

You can also start the server with the `MCPStart` command, and check it with `MCPStatus`.

Two checkboxes control what happens when Rhino starts:

- **Start the MCP server when Rhino starts:** the server is ready without running a command.
- **Load AI-created commands when Rhino starts:** commands that an AI created for you are available in each session.

## External agents

This list shows the AI applications that Rhino can set up for you. Each application has one of three states:

| State | Meaning | What to do |
|---|---|---|
| **Add** button | Rhino found the application, and Rhino is not in its MCP settings | Click **Add** |
| **Added** | Rhino is in the application's MCP settings | Nothing. Click **Remove** to take it out. |
| **Not found** | Rhino did not find the application on this computer | Install the application, then open this tab again |

**Add** writes an entry named `rhino` into the application's own MCP settings file. **Remove** deletes that entry. Nothing else in the file changes. If the application was open, you may need to restart it.

For reference, Rhino 9.3 looks for these applications:

| Application | Settings file |
|---|---|
| Claude Code | `.claude.json` in your home folder |
| Codex | `.codex/config.toml` |
| Antigravity | `.gemini/config/mcp_config.json` |
| Hermes | `config.yaml` in the Hermes folder |
| VS Code | `.copilot/mcp-config.json` |
| LM Studio | `.lmstudio/mcp.json` |
| Pi | `.pi/agent/mcp.json` |

To see the full path for an application, right-click it and choose **Copy Config Path**.

Claude Desktop and Gemini CLI are not in this list. To set them up, see [Claude Desktop](../connector/) and [Gemini CLI](../gemini/).

## Set up another app

Use this section for an MCP-capable application that is not in the list, such as Cursor. There are two ways:

- **Add the entry yourself.** Click **Copy**, and paste the entry into the application's MCP settings. It looks like this:

    ```json
    {
      "mcpServers": {
        "rhino": {
          "command": "C:\\Users\\you\\AppData\\Roaming\\McNeel\\Rhinoceros\\ai\\bin\\rhino-mcp-router.exe",
          "env": {
            "RHINO_MCP_DEFAULT_VERSION": "9"
          }
        }
      }
    }
    ```

- **Let the application do it.** Click the second **Copy** to copy the prompt below the entry, and paste it into the application. The prompt asks the application to install the Rhino MCP server and gives it the entry, so the application adds the entry itself. It looks like this:

    ```text
    Install the RhinoAI MCP server. The entry is:

    "rhino": {"command":"C:\\Users\\you\\AppData\\Roaming\\McNeel\\Rhinoceros\\ai\\bin\\rhino-mcp-router.exe","env":{"RHINO_MCP_DEFAULT_VERSION":"9"}}

    It is very important you tell the user to reload after this.
    ```

Either way, reload or restart the application afterward so that it finds the new server.

The entry starts the Rhino MCP router, a small program that finds your running Rhino and passes requests to it. Use the entry from your own computer, because the path is different for each user.

## Advanced

The **Advanced** section has options for the router. Most people do not need to change them. A gray value is the default.

| Option | Default | What it does |
|---|---|---|
| **Rhino version to start** | `9` in Rhino 9 | The version of Rhino the router starts when the application has not chosen one: `8`, `9`, or `WIP`. |
| **Startup wait (seconds)** | `120` | How long the router waits for Rhino to start before it reports a failure. Raise it on a slow computer. |
| **Tool wait (seconds)** | `600` | How long a single request can run before the router stops waiting. The work keeps running in Rhino. |
| **Rhino 8 path** | (installed default) | The Rhino 8 program to start, if it is not in the usual location. |
| **Rhino 9 path** | (installed default) | The Rhino 9 program to start, if it is not in the usual location. |

Changing an option changes the entry and the prompt under **Set up another app**, and the entry that **Add** writes for the applications in the list. After a change, update the entry in each application that already has one: click **Remove** and then **Add**, or copy the new entry.

## Next steps

- [Getting Started with Rhino MCP](../overview/) has workflow ideas and prompts to try.
- [Troubleshooting](/guides/ai/troubleshooting/) covers common connection problems.
