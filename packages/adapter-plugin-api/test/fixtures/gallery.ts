import { fakeImage, type FakeFile } from "../fake.ts";

const photo = fakeImage("a0000000-0000-4000-8000-000000000001");
const box = { width: 100, height: 100 };

/** A grid board: image and gradient fills, a boolean, a mask group and effects. */
export const gallery: FakeFile = {
  shapes: [
    {
      type: "board",
      name: "Gallery",
      x: 0,
      y: 0,
      width: 400,
      height: 300,
      clipContent: false,
      horizontalSizing: "fix",
      verticalSizing: "fix",
      grid: {
        dir: "row",
        rows: [
          { type: "fixed", value: 120 },
          { type: "auto", value: null },
        ],
        columns: [
          { type: "flex", value: 1 },
          { type: "percent", value: 50 },
        ],
        rowGap: 8,
        columnGap: 8,
        paddingType: "multiple",
        verticalPadding: 0,
        horizontalPadding: 0,
        topPadding: 1,
        rightPadding: 2,
        bottomPadding: 3,
        leftPadding: 4,
        justifyItems: "stretch",
        alignItems: "center",
      },
      children: [
        {
          type: "rectangle",
          name: "Photo",
          x: 4,
          y: 1,
          ...box,
          fills: [
            { fillOpacity: 0.9, fillImage: photo },
            {
              fillOpacity: 1,
              fillColorGradient: {
                type: "radial",
                startX: 0.5,
                startY: 0.5,
                endX: 1,
                endY: 1,
                width: 0.8,
                stops: [
                  { color: "#ff0000", opacity: 1, offset: 0 },
                  { color: "#0000ff", opacity: 0, offset: 1 },
                ],
              },
            },
          ],
          layoutChild: {
            absolute: false,
            zIndex: 2,
            horizontalSizing: "fill",
            verticalSizing: "fix",
            alignSelf: "center",
            marginType: "simple",
            verticalMargin: 5,
            horizontalMargin: 6,
            topMargin: 5,
            rightMargin: 6,
            bottomMargin: 0,
            leftMargin: 0,
            minWidth: null,
            maxWidth: null,
            minHeight: null,
            maxHeight: null,
          },
          layoutCell: { row: 1, column: 2, rowSpan: 2, columnSpan: 1, areaName: "hero" },
        },
      ],
    },
    {
      type: "group",
      name: "Masked",
      x: 500,
      y: 20,
      width: 200,
      height: 100,
      mask: true,
      children: [
        {
          type: "ellipse",
          name: "Same photo",
          x: 510,
          y: 25,
          ...box,
          constraintsHorizontal: "scale",
          constraintsVertical: "center",
          blendMode: "multiply",
          fills: [{ fillOpacity: 1, fillImage: photo }],
          blur: { value: 4, hidden: false },
          backgroundBlur: { value: 8, hidden: false },
        },
        {
          type: "boolean",
          name: "Cut",
          x: 600,
          y: 20,
          ...box,
          rotation: 45,
          fills: [{ fillColor: "#00ff00", fillOpacity: 0.5 }],
          commands: [
            { command: "M", params: { x: 600, y: 20 } },
            { command: "H", params: { x: 700 } },
            { command: "V", params: { y: 120 } },
            {
              command: "A",
              params: { rx: 50, ry: 50, xAxisRotation: 0, sweepFlag: true, x: 600, y: 120 },
            },
            { command: "Z" },
          ],
          children: [{ type: "rectangle", name: "Source", x: 600, y: 20, ...box }],
        },
      ],
    },
  ],
};
