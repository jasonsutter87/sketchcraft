// Shared by the Tags panel stories (#558): six tags, each on a box in its own group.

export const TAGS = ['Walls', 'Roof', 'Floors', 'Doors', 'Furniture', 'Plumbing'];

// a box per tag, side by side, each in a group on its own tag
export const buildTags = async (X) => {
  for (const [i, tag] of TAGS.entries()) {
    const g = (await X({ cmd: 'begin_group', name: `${tag} part` })).group;
    const r = await X({ cmd: 'rect', from: [i * 2, 0, 0], to: [i * 2 + 1, 1, 0] });
    await X({ cmd: 'pushpull', face: r.face, distance: 1, toward: [0, 0, 1] });
    await X({ cmd: 'end_group' });
    await X({ cmd: 'tag', ids: [g], tag });
  }
  await X({ cmd: 'tag_visible', tag: 'Roof', visible: false });
  await X({ cmd: 'tag_color', tag: 'Walls', color: [0.9, 0.3, 0.3] });
};

