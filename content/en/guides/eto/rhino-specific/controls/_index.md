+++
aliases = [ ]
authors = [ "gijs" ]
categories = [ "Eto" ]
description = "The controls in Rhino.UI.Controls that make a plug-in panel look and behave like Rhino's own panels."
keywords = [ "rhino", "developer", "eto", "ui", "ux", "panel", "controls", "icons" ]
languages = [ "C#" ]
sdk = "eto"
title = "Rhino Controls"
type = "guides"

[admin]
TODO = ""
origin = ""
picky_sisters = ""
state = ""

[included_in]
platforms = [ "Windows", "Mac" ]
since = 9

[page_options]
  block_webcrawlers = true

+++

The `Rhino.UI.Controls` namespace contains the controls Rhino builds its own panels from: the icon toolbar at the top of a panel, sliders with a number field, unit-aware number boxes, collapsible sections and more. If your plug-in uses them, its panels look like Rhino's and behave the way Rhino users expect, and you don't have to write these controls yourself.

This page covers the controls a plug-in panel is most likely to need. Each heading matches a control in the sample below.

{{< call-out note "Rhino.UI.dll" >}}
These controls live in Rhino.UI.dll, which comes with the RhinoCommon NuGet package. They are public, but they are not yet listed in the [RhinoCommon API reference](/api/rhinocommon/), and some of their members may change between Rhino versions.
{{< /call-out >}}

## The sample

The [SampleCsRhinoControls](https://github.com/mcneel/rhino-developer-samples/tree/9/rhinocommon/cs/SampleCsRhinoControls) plug-in adds a **Rhino Controls** panel that shows every control on this page. Each control has an info button next to it that opens its section here.

<img src="/images/eto/rhino-controls/sample-panel.png" width="320" alt="The Rhino Controls panel of the sample">

To try it:

1. Build the sample for Rhino 9.
2. Package it with Yak, as the sample's README describes, and install the package.
3. Run the `SampleCsRhinoControls` command to open the panel.

## Rhino's padding and spacing {#rhinolayout}

`RhinoLayout` holds the padding and spacing values Rhino's panels and dialogs use. Use them instead of numbers of your own, so your UI matches Rhino on Windows and on Mac, where panels have more padding.

| Value | Windows | Mac |
| --- | --- | --- |
| `RhinoLayout.Padding(PaddingType.RhinoPanel)` | 4 | 8 |
| `RhinoLayout.Padding(PaddingType.Dialog)` | 8 | 8 |
| `RhinoLayout.Padding(PaddingType.Indented)` | 8 on the left | 8 on the left |
| `RhinoLayout.Spacing(SpacingType.Panel)` | 5, 5 | 5, 5 |
| `RhinoLayout.Spacing(SpacingType.Dialog)` | 5, 5 | 5, 5 |

```cs
using Eto.Forms;
using Rhino.UI.Controls;

var layout = new TableLayout
{
  Padding = RhinoLayout.Padding(RhinoLayout.PaddingType.RhinoPanel),
  Spacing = RhinoLayout.Spacing(RhinoLayout.SpacingType.Panel),
};
```

### RhinoPanelTableLayout {#rhinopaneltablelayout}

A `TableLayout` with the panel padding and spacing already set. `RhinoDialogTableLayout` does the same for dialogs, and `RhinoPanelStackLayout` for stack layouts.

```cs
using Eto.Forms;
using Rhino.UI.Controls;

var layout = new RhinoPanelTableLayout();
layout.Rows.Add(new CheckBox { Text = "Show edges" });
layout.Rows.Add(new CheckBox { Text = "Show isocurves" });
```

### RhinoButtonRow {#rhinobuttonrow}

A toolbar-like row of icon buttons with no space between them, as in the Linetypes and Macro Editor panels. It doesn't wrap. For the row of icons at the top of a panel, use [TopRowButtonLayout](#toprowbuttonlayout) instead.

<img src="/images/eto/rhino-controls/rhinobuttonrow.png" width="276" alt="RhinoButtonRow with three icon buttons">

```cs
using Rhino.Resources;
using Rhino.UI.Controls;

var row = new RhinoButtonRow();
row.AddButton(new ImageToolTipButton(ResourceIds.Svg_namedItemSaveHotSvg, null, "Save", null));
row.AddButton(new ImageToolTipButton(ResourceIds.Svg_namedItemImportFrom3dmFileHotSvg, null, "Import", null));
```

Text buttons in a `RhinoButtonRow` touch each other. Put them in a `StackLayout` with Rhino's spacing instead:

```cs
using Eto.Forms;
using Rhino.UI.Controls;

var buttons = new StackLayout
{
  Orientation = Orientation.Horizontal,
  Spacing = RhinoLayout.Spacing(RhinoLayout.SpacingType.Dialog).Width,
  Items = { new Button { Text = "Apply" }, new Button { Text = "Reset" } },
};
```

## Buttons

### TopRowButtonLayout {#toprowbuttonlayout}

The row of icon buttons at the top of panels such as Layers, Layouts and Rendering. It sizes the icons with the panel button size from Rhino's settings, and wraps them when the panel is narrow. Set `ItemPadding` to 0 to space the icons the way Rhino does.

<img src="/images/eto/rhino-controls/toprowbuttonlayout.png" width="288" alt="TopRowButtonLayout with add, remove, delete, move and restore buttons">

```cs
using Rhino.Resources;
using Rhino.UI.Controls;

var add = new ImageToolTipButton(ResourceIds.PlusCircleSvg, ResourceIds.PlusCircleGraySvg, "Add", null);
var delete = new ImageToolTipButton(
  ResourceIds.Svg_namedItemDeleteHotSvg,
  ResourceIds.Svg_namedItemDeleteGraySvg,
  "Delete",
  null);

var toolbar = new TopRowButtonLayout
{
  ItemPadding = 0,
  Items = { add, delete },
};
```

### ImageButton {#imagebutton}

A flat icon button with Rhino's hover and pressed colors, for a button that does one thing on a click. It shows `DisabledImage` when `Enabled` is false. Use `Click` or `Command` to respond; both only react to the left mouse button.

<img src="/images/eto/rhino-controls/imagebutton.png" width="165" alt="ImageButton">

Create it from Rhino resource ids, through the `ImageToolTipButton` constructor, and pass `null` for the right-click tooltip. Only then does the button size its icons to the **Panel Buttons** size in Rhino's settings, and reload them when that size or the light or dark theme changes. If you set `Image` yourself, the button keeps the size of that image and doesn't follow the theme.

```cs
using Rhino;
using Rhino.Resources;
using Rhino.UI.Controls;

var save = new ImageToolTipButton(ResourceIds.Svg_namedItemSaveHotSvg, null, "Save", null);
save.Click += (s, e) => RhinoApp.WriteLine("Saved");
```

### ImageToolTipButton {#imagetooltipbutton}

An `ImageButton` for a button that does one thing on a left click and another on a right click. Its tooltip shows both, each next to a mouse button. The Layers panel uses it this way: a left click on **New Layer** adds a layer, and a right click adds one with a random color.

<img src="/images/eto/rhino-controls/imagetooltipbutton.png" width="165" alt="ImageToolTipButton">

The constructor takes the resource ids of the normal and the disabled icon, then the left-click and the right-click tooltip. Pass `null` for the disabled icon or the right-click tooltip to leave it out. `Click` only fires for the left mouse button, so handle `MouseUp` and check which button was released:

```cs
using Eto.Forms;
using Rhino;
using Rhino.Resources;
using Rhino.UI.Controls;

var import = new ImageToolTipButton(
  ResourceIds.Svg_namedItemImportFrom3dmFileHotSvg,
  null,
  "Import",
  "Import and replace existing items");
import.MouseUp += (s, e) =>
{
  var replace = e.Buttons == MouseButtons.Alternate;
  RhinoApp.WriteLine(replace ? "Import and replace" : "Import");
};
```

### LockButton {#lockbutton}

A small lock that toggles between closed and open, as next to the sizes in the Array Curve options or the areas in the Rendering panel's Safe Frame section. Each click flips `Unlocked` and raises `UnlockedChanged`. Bind to `UnlockedBinding` to tie it to a view model. It's in the `Rhino.UI.DialogPanels` namespace.

<img src="/images/eto/rhino-controls/lockbutton.png" width="160" alt="LockButton">

```cs
using Rhino;
using Rhino.UI.DialogPanels;

var lockButton = new LockButton { ToolTip = "Lock the proportions" };
lockButton.UnlockedChanged += (s, e) =>
  RhinoApp.WriteLine(lockButton.Unlocked ? "Unlocked" : "Locked");
```

Its icons are always 16 × 16 pixels: it doesn't follow the panel button size in Rhino's settings.

### SegmentedButton {#segmentedbutton}

Joined buttons where one or more segments stay selected, like the text alignment buttons in the Text panel. A segmented button is ideal for quick access to several options, three or more, like G0, G1 and G2 in GlobalEdgeContinuity or the range buttons in FilletSrf; see [Choosing between radio buttons, a drop-down and a segmented button](#choosing-between-radio-buttons-a-drop-down-and-a-segmented-button). `SegmentedButton` is an Eto control, not a Rhino one; Rhino's style gives it the Rhino look. Use `SegmentedSelectionMode.Single` for a choice of one, and `Multiple` for options that toggle on their own, such as bold, italic and underline. A segment shows its `Text` or its `Image`; icons keep it narrow enough for a panel.

<img src="/images/eto/rhino-controls/segmentedbutton.png" width="212" alt="SegmentedButton with left, center and right alignment">

```cs
using Eto.Drawing;
using Eto.Forms;
using Rhino;
using Rhino.Resources;

ButtonSegmentedItem Item(string id, string tip) => new ButtonSegmentedItem
{
  Image = Assets.Rhino.Eto.Icons.TryGet(id, new Size(16, 16)),
  ToolTip = tip,
};

var alignment = new SegmentedButton
{
  SelectionMode = SegmentedSelectionMode.Single,
  Items =
  {
    Item(ResourceIds.Svg_textLeftSvg, "Left"),
    Item(ResourceIds.Svg_textCenterSvg, "Center"),
    Item(ResourceIds.Svg_textRightSvg, "Right"),
  },
  SelectedIndex = 0,
};
alignment.SelectedIndexesChanged += (s, e) =>
  RhinoApp.WriteLine(alignment.SelectedItem?.ToolTip);
```

### OSnapButtonToggle {#osnapbuttontoggle}

The on and off text button of the Osnap and Selection Filter panels, drawn in Rhino's checked and pressed colors. Each click flips `Checked` and raises `CheckedChanged`. Setting `Text` also sizes the button. It's in the `Rhino.UI.DialogPanels` namespace.

<img src="/images/eto/rhino-controls/osnapbuttontoggle.png" width="179" alt="OSnapButtonToggle, checked">

```cs
using Rhino;
using Rhino.UI.DialogPanels;

var toggle = new OSnapButtonToggle { Text = "Snap", Checked = true };
toggle.CheckedChanged += (s, e) => RhinoApp.WriteLine($"Snap: {toggle.Checked}");
```

Leave `OSnapMode` and `IsSelFilter` unset; those tie the button to the Osnap and Selection Filter panels. To show an icon, set `Icon`, and set `IconResourceId` and `IconSize` too, so the icon reloads when the theme changes. Set `ShowText = false` for an icon only.

Rhino's status bar buttons, such as Grid Snap and Ortho, are not public.

### AddRemoveButton {#addremovebutton}

The joined + and − buttons that sit under a list.

<img src="/images/eto/rhino-controls/addremovebutton.png" width="179" alt="AddRemoveButton">

```cs
using Rhino;
using Rhino.UI.Controls;

var addRemove = new AddRemoveButton();
addRemove.Added += (s, e) => RhinoApp.WriteLine("Add");
addRemove.Removed += (s, e) => RhinoApp.WriteLine("Remove");
```

## Labels and dividers

### LabelSeparator {#labelseparator}

A heading followed by a line, used to group the fields in a panel.

<img src="/images/eto/rhino-controls/labelseparator.png" width="276" alt="LabelSeparator">

```cs
using Rhino.UI.Controls;

var heading = new LabelSeparator { Text = "Display" };
```

### Divider {#divider}

A line in Rhino's border color. It is horizontal when it is wider than it is tall, and vertical otherwise. Set `ForceHorizontalLine` to keep it horizontal.

<img src="/images/eto/rhino-controls/divider.png" width="276" alt="Divider">

```cs
using Rhino.UI.Controls;

var divider = new Divider { Height = 9 };
```

### StaticAlignedLabel {#staticalignedlabel}

A `Label` that is vertically centered, so it lines up with the text box or drop-down next to it.

<img src="/images/eto/rhino-controls/staticalignedlabel.png" width="276" alt="StaticAlignedLabel">

```cs
using Eto.Forms;
using Rhino.UI.Controls;

var label = new StaticAlignedLabel(TextAlignment.Right) { Text = "Radius" };
```

## Input

### CheckBox {#checkbox}

Rhino has no check box of its own: use Eto's `CheckBox`, which Rhino's style gives the Rhino look. In Rhino's panels the box comes first and its text after it, with no separate label in front. Stack check boxes vertically, one per row, rather than next to each other.

<img src="/images/eto/rhino-controls/checkbox.png" width="276" alt="Two check boxes, stacked">

```cs
using Eto.Forms;
using Rhino.UI.Controls;

var checkBoxes = new StackLayout
{
  Spacing = RhinoLayout.Spacing(RhinoLayout.SpacingType.Panel).Height,
  Items =
  {
    new CheckBox { Text = "Show edges", Checked = true },
    new CheckBox { Text = "Show isocurves" },
  },
};
```

### RadioButtonList {#radiobuttonlist}

Eto's radio buttons, for a choice of one out of a few options. Like check boxes, stack them vertically.

<img src="/images/eto/rhino-controls/radiobuttonlist.png" width="276" alt="Three radio buttons, stacked">

```cs
using Eto.Forms;
using Rhino.UI.Controls;

var displayMode = new RadioButtonList
{
  Orientation = Orientation.Vertical,
  Spacing = RhinoLayout.Spacing(RhinoLayout.SpacingType.Panel),
  Items = { "Wireframe", "Shaded", "Rendered" },
  SelectedIndex = 1,
};
```

#### Choosing between radio buttons, a drop-down and a segmented button

- **Radio buttons** suit two or three options: all of them stay visible.
- **A [segmented button](#segmentedbutton)** gives quick access to several options, three or more, in one row. Examples are G0, G1 and G2 in GlobalEdgeContinuity, and the six range buttons, from 0.01 to 1000, in FilletSrf.
- **A [`DropDown`](/guides/eto/controls/#drop-down-api)** is the choice when space is limited: it takes one row however many options it has.

### Slider {#slider}

The slider with a number field from panels such as Zebra. Pass `true` as the second argument to show the value as a percentage. Read and set the value with `Value1`.

<img src="/images/eto/rhino-controls/slider.png" width="276" alt="Two sliders, one with a percentage">

```cs
using Rhino.UI.Controls;

var frequency = new Slider(null, false) { Value1 = 50, Decimals = 0 };
var opacity = new Slider(null, true) { Value1 = 25 };
```

#### Aligning a slider with its label

A `Slider` keeps its bar at the top of the height it gets, so in a row with a label or a button the bar sits too high. To line them up:

- Put the slider in a `TableLayout` with an empty row above and below it, so it is centered vertically.
- Use a [StaticAlignedLabel](#staticalignedlabel) for the label, which is centered too.
- Center any button at the end of the row the same way.

```cs
using Eto.Forms;
using Rhino.UI.Controls;

var slider = new Slider(null, false) { Value1 = 50, Decimals = 0 };
var centered_slider = new TableLayout { Rows = { null, new TableRow(slider), null } };

var row = new TableLayout
{
  Spacing = RhinoLayout.Spacing(RhinoLayout.SpacingType.Panel),
  Rows =
  {
    new TableRow(
      new StaticAlignedLabel { Text = "Frequency" },
      new TableCell(centered_slider, true))
  },
};
```

To line up the sliders of several rows in one column, give their labels the same width, as the sample's `DemoSection` does.

### NumericUpDownWithUnitParsing {#numericupdownwithunitparsing}

A number field that understands units and arithmetic. Users can type `1in` or `2*3`, and the value is converted to the unit system you set. Call `SetFormatUnitSystem(doc)` to use a document's units.

<img src="/images/eto/rhino-controls/numericupdownwithunitparsing.png" width="276" alt="NumericUpDownWithUnitParsing">

```cs
using Rhino;
using Rhino.UI;
using Rhino.UI.Controls;

var distance = new NumericUpDownWithUnitParsing
{
  Value = 10,
  DecimalPlaces = 2,
  MinValue = 0,
  MaxValue = 1000,
};
distance.SetFormatUnitSystem(UnitSystem.Millimeters, DistanceDisplayMode.Decimal);
```

### DisplayAndPrintColorPicker {#displayandprintcolorpicker}

The display and print color swatches from the Properties panel. Each swatch can be an explicit color or come from a source such as the layer or the object. Use `PickerMode` to show only the display color, or both.

<img src="/images/eto/rhino-controls/displayandprintcolorpicker.png" width="276" alt="DisplayAndPrintColorPicker">

```cs
using Eto.Drawing;
using Rhino;
using Rhino.UI.Controls;

var color = new DisplayAndPrintColorPicker
{
  PickerMode = DisplayAndPrintColorPickerMode.Dual,
  DisplaySourceMode = DisplayAndPrintColorSourceMode.ByLayer,
  PrintSourceMode = DisplayAndPrintColorSourceMode.Color,
  PrintColor = Colors.Black,
};
color.ValueChanged += (s, e) => RhinoApp.WriteLine(color.DisplayResolvedColor.ToString());
```

### RichTextAreaWithAlternateText {#richtextareawithalternatetext}

A rich text box that shows placeholder text, such as "(varies)" when several objects are selected, until the user types.

<img src="/images/eto/rhino-controls/richtextareawithalternatetext.png" width="276" alt="RichTextAreaWithAlternateText with its placeholder text">

```cs
using Rhino.UI.Controls;

var notes = new RichTextAreaWithAlternateText { Height = 60 };
notes.AlternateTextArea.Text = "Type notes here";
```

## Grouping

### RhinoGroupBox {#rhinogroupbox}

A `LabelSeparator` heading with its content indented below it. Rhino uses this instead of a framed `GroupBox`.

<img src="/images/eto/rhino-controls/rhinogroupbox.png" width="276" alt="RhinoGroupBox">

```cs
using Eto.Forms;
using Rhino.UI.Controls;

var group = new RhinoGroupBox(RhinoLayout.SpacingType.Panel)
{
  Text = "Edges",
  Content = new CheckBox { Text = "Show naked edges" },
};
```

### RhinoIndentedPanel {#rhinoindentedpanel}

Indents its content by Rhino's standard indent. Use it for options that only apply when the option above them is on.

<img src="/images/eto/rhino-controls/rhinoindentedpanel.png" width="276" alt="RhinoIndentedPanel with a dependent option">

```cs
using Eto.Forms;
using Rhino.UI.Controls;

var parent = new CheckBox { Text = "Show grid", Checked = true };
var child = new CheckBox { Text = "Show grid axes" };
parent.CheckedChanged += (s, e) => child.Enabled = parent.Checked == true;

var layout = new RhinoPanelTableLayout();
layout.Rows.Add(parent);
layout.Rows.Add(new RhinoIndentedPanel { Content = child });
```

### PanelWithBorder {#panelwithborder}

A panel with a one-pixel border, like the frame around a list. On Windows it uses Rhino's border and content colors. On Mac set both: `BorderColor` fills the whole panel, and `BackgroundColor` covers it inside the border. `Padding` sets the border thickness, so put any padding on the content instead.

<img src="/images/eto/rhino-controls/panelwithborder.png" width="276" alt="PanelWithBorder">

```cs
using Eto.Forms;
using Rhino.UI;
using Rhino.UI.Controls;

var bordered = new PanelWithBorder
{
  BorderColor = ThemeSettings.Content.Entry.Enabled.Border,
  BackgroundColor = ThemeSettings.Content.Background,
  Content = new Panel
  {
    Padding = RhinoLayout.Padding(RhinoLayout.PaddingType.RhinoPanel),
    Content = new Label { Text = "Preview" },
  },
};
```

### EtoCollapsibleSectionHolder {#etocollapsiblesectionholder}

A stack of collapsible sections, like the Properties panel. The holder draws each section's header, scrolls when the sections don't fit, and remembers which ones the user collapsed. Derive each section from `EtoCollapsibleSection` and give it a `Guid` attribute, so its collapsed state is saved.

<img src="/images/eto/rhino-controls/etocollapsiblesectionholder.png" width="300" alt="Collapsed and expanded section headers">

```cs no-compile
using System.Runtime.InteropServices;
using Rhino.UI;
using Rhino.UI.Controls;

[Guid("C3F53A1D-173C-4E48-91F5-FA3E5C1564A0")]
public class DisplaySection : EtoCollapsibleSection
{
  public DisplaySection()
  {
    var layout = new RhinoPanelTableLayout();
    // Keep the top and bottom padding, but drop the sides: the section already
    // indents its content, and this lines it up with the header text.
    var padding = layout.Padding;
    layout.Padding = new Eto.Drawing.Padding(0, padding.Top, 0, padding.Bottom);
    layout.Rows.Add(new Eto.Forms.CheckBox { Text = "Show edges" });
    Content = layout;
  }

  public override LocalizeStringPair Caption => new LocalizeStringPair("Display", "Display");
  public override int SectionHeight => Content.Height;
}

var holder = new EtoCollapsibleSectionHolder();
holder.Add(new DisplaySection());
```

The holder already indents each section's content, so a section's layout needs no left or right padding of its own. Without it, the content lines up with the text of the section's header, as in the snippet above.

A panel with a [TopRowButtonLayout](#toprowbuttonlayout) puts it above the holder, not in a section, so the buttons stay put while the sections scroll. Give the holder's row `ScaleHeight`, so it takes the rest of the panel:

```cs no-compile
using Eto.Forms;
using Rhino.UI.Controls;

var sections_row = new TableRow(holder) { ScaleHeight = true };
Content = new RhinoPanelTableLayout
{
  Rows = { new TableLayout { Rows = { toolbar, sections_row } } },
};
```

## Viewport

### ViewportControl {#viewportcontrol}

A live Rhino viewport you can put in a form or dialog. It shows the active document, and users can rotate, pan and zoom it. It has no size of its own, so set the `ClientSize` of the window. On Mac it stays blank inside an `EtoCollapsibleSectionHolder`, so the sample opens it in a window of its own.

```cs
using Eto.Drawing;
using Eto.Forms;
using Rhino;
using Rhino.UI;
using Rhino.UI.Controls;

var form = new Form
{
  Title = "ViewportControl",
  Padding = RhinoLayout.Padding(RhinoLayout.PaddingType.Dialog),
  Resizable = true,
  ClientSize = new Size(340, 260),
  Content = new ViewportControl(),
};
form.UseRhinoStyle();
form.Show(RhinoDoc.ActiveDoc);
```

## Rhino Icons {#rhino-icons}

Rhino.UI.dll contains Rhino's icons, and `Rhino.Resources.ResourceIds` lists them. For a button, pass the id to [ImageToolTipButton](#imagetooltipbutton). To use an icon anywhere else, load it with `Assets.Rhino.Eto.Icons`. Pass `null` for the dark mode argument to get the version that matches Rhino's current theme.

<img src="/images/eto/rhino-controls/rhino-icons.png" width="246" alt="The general-purpose Rhino icons">

```cs
using Eto.Drawing;
using Rhino.Resources;

var icon = Assets.Rhino.Eto.Icons.TryGet(ResourceIds.Svg_namedItemHelpSvg, new Size(16, 16), null);
```

`ResourceIds` also lists Rhino's command and panel icons. They stand for Rhino features, so don't use them for something else. The general-purpose icons that suit plug-in panels include:

| Purpose | ResourceIds |
| --- | --- |
| Add, remove, delete | `PlusCircleSvg`, `RemoveObjectsSvg`, `Svg_namedItemDeleteHotSvg` |
| Move up, move down | `Svg_namedItemUpHotSvg`, `Svg_namedItemDownHotSvg` |
| Copy, paste | `Svg_namedItemCopyHotSvg`, `Svg_namedItemPasteHotSvg` |
| Save, restore, import | `Svg_namedItemSaveHotSvg`, `Svg_namedItemRestoreHotSvg`, `Svg_namedItemImportFrom3dmFileHotSvg` |
| Properties, help | `Svg_namedItemPropertiesHotSvg`, `Svg_namedItemHelpSvg` |
| Menu, search, filter, settings | `Svg_PanelsHamburgerSvg`, `Svg_PanelsSearchSvg`, `FilterMenuBlueSvg`, `GearSvg` |
| Refresh | `RefreshSvg` |
| Arrows | `BackSvg`, `ForwardSvg`, `UpSvg`, `DownSvg` |
| Lock, on and off | `Svg_LockSmallClosedSvg`, `Svg_LockSmallOpenSvg`, `OnSvg`, `OffSvg` |
| Status | `CheckSvg`, `CheckPassSvg`, `CheckFailSvg`, `Svg_WarningSvg` |
| Pick | `Svg_pickSvg` |

Many toolbar icons come in a colored `Hot` version and a `Gray` version. Pass the gray one as the disabled icon of an `ImageToolTipButton`.

The **Rhino Icons** section of the sample panel shows all of these. Hover an icon to see its name, or click it to print the name on the command line.

## Related topics

- [Rhino specific Eto](/guides/eto/rhino-specific/)
- [Tabbed Panels](/guides/rhinocommon/tabbed-panels/)
- [Creating a multi-targeted Rhino plug-in package](/guides/yak/creating-a-multi-targeted-rhino-plugin-package/)
