// Stable links are independent of both the visit order and the scene filenames.
export const spaces = [
  {
    id:'sonoma', title:'Vertical Panorama Pavilion', place:'Sonoma, California', year:2022,
    address:'The Donum Estate, Sonoma', initial:1,
    by:'Studio Other Spaces · Olafur Eliasson and Sebastian Behmann',
    text:'Look up through 832 panes of glass. Their colors form a calendar of the vineyard’s sunlight, wind, temperature and humidity. Watch the pattern shift across the path as the sun drops.',
    source:'https://www.studiootherspaces.net/project/vertical_panorama.html',
    load:()=>import('./sonoma.js?v=5')
  },
  {
    id:'fjordenhus', title:'Fjordenhus', place:'Vejle, Denmark', year:2018,
    address:'Vejle Harbour', initial:0,
    by:'Olafur Eliasson and Sebastian Behmann with Studio Olafur Eliasson',
    text:'Cross the footbridge and follow the brick arches to the water. Four overlapping cylinders form the building. From inside the public ground floor, openings in the walls frame the fjord.',
    source:'https://www.studiootherspaces.net/project/fjordenhus.html',
    load:()=>import('./fjord.js?v=6')
  },
  {
    id:'rainbow', title:'Your rainbow panorama', place:'Aarhus, Denmark', year:2011,
    address:'ARoS Aarhus Art Museum', initial:0,
    by:'Olafur Eliasson',
    text:'Walk the full circle above the museum. Pick out a rooftop, keep it in sight and move along the glass. Watch the same city change color as you walk.',
    source:'https://www.aros.dk/en/aros-collection/olafur-eliasson-your-rainbow-panorama-2011/',
    load:()=>import('./rainbow.js?v=6')
  },
  {
    id:'harpa', title:'Harpa Concert Hall', place:'Reykjavík, Iceland', year:2011,
    address:'Reykjavík harbour', initial:0,
    by:'Façades by Olafur Eliasson and Studio Olafur Eliasson with Henning Larsen Architects',
    text:'Stand beside the south façade and look up. The repeating forms are called quasi bricks. Walk along the foyer and see which glass faces catch the light as your angle changes.',
    source:'https://www.studiootherspaces.net/project/facades-of-harpa.html',
    load:()=>import('./harpa.js?v=6')
  }
];

export function destination(url) {
  const params=new URL(url).searchParams;
  const index=Math.max(0,spaces.findIndex(s=>s.id===params.get('space')));
  const view=params.get('view');
  return {index, view:/^[0-3]$/.test(view) ? +view : spaces[index].initial};
}

export function linkTo(url,index,view=spaces[index].initial){
  const next=new URL(url);
  if(index)next.searchParams.set('space',spaces[index].id);
  else next.searchParams.delete('space');
  if(view===spaces[index].initial)next.searchParams.delete('view');
  else next.searchParams.set('view',String(view));
  return next.href;
}
