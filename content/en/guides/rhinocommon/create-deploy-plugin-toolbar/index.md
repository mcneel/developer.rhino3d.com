+++
aliases = ["/en/5/guides/rhinocommon/create-deploy-plugin-toolbar/", "/en/6/guides/rhinocommon/create-deploy-plugin-toolbar/", "/en/7/guides/rhinocommon/create-deploy-plugin-toolbar/", "/en/wip/guides/rhinocommon/create-deploy-plugin-toolbar/"]
authors = [ "dale" ]
categories = [ "Advanced" ]
description = "This guide covers the creation and deployment of plugin toolbars."
keywords = [ "RhinoCommon", "C/C++", "Rhino", "Toolbar", "Plugin" ]
languages = [ "C#", "C/C++" ]
sdk = [ "RhinoCommon", "C/C++" ]
title = "Creating and Deploying Plugin Toolbars"
type = "guides"
weight = 1

[admin]
TODO = ""
origin = ""
picky_sisters = ""
state = ""

[included_in]
platforms = [ "Windows" ]
since = 0

[page_options]
byline = true
toc = true
toc_type = "single"
+++


## Question

How can I create one or more toolbars for my plugin, and how can I deploy these toolbars with my plugin?

## Answer

If you want to create Rhino-style toolbars, then use Rhino's `Toolbar` command. You can save your custom toolbars in your own Rhino User Interface (RUI) file. For details on creating toolbars, see the Rhino help file.

If you give your custom RUI file the exact same name as the plugin RHP file and install it in the folder containing the RHP file, then Rhino will automatically open it the first time your plugin loads. For example:

```text
MyPlugin.rhp
MyPlugin.rui
```

Only the file names need to match. The names of the toolbars inside the RUI file can be anything you like.

The same rule applies when you distribute your plugin as a Yak package for the Package Manager. Include the RUI file in the package next to the RHP file.

## Toolbar Groups

Opening an RUI file does not, by itself, show its toolbars. Rhino only displays toolbars that belong to a toolbar group. When your plugin's RUI file is opened for the first time, Rhino creates a container for each toolbar group in the file. A toolbar that is not in a group is loaded, but it is not shown.

Before you deploy your RUI file, open it in a text editor and check the `tool_bar_groups` section. If it is empty, as shown below, none of your toolbars will appear when the plugin is installed:

```xml
<tool_bar_groups />
```

To fix this, open the RUI file in Rhino, make sure each toolbar you want displayed is in a group, and save the file. Then verify that the `tool_bar_groups` section is no longer empty.

## Testing

Rhino remembers the toolbar layout between sessions, and it opens a plugin's RUI file automatically only the first time the plugin loads. If you change your RUI file, test the updated plugin on a computer or user account that has not loaded the plugin before.
