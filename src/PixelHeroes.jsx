const COLORS = {
  G: '#5fbf4a', W: '#ffffff', K: '#1b1d24', S: '#aeb7c6', Y: '#e9b949',
  O: '#ee8434', T: '#2f8f83', B: '#7a4a2b', M: '#8d86c9', C: '#6ee7f9', R: '#f87171',
}

const HEROES = {
  'Frog knight': [
    '..GG....GG..', '.GWKG..GKWG.', '.GGGGGGGGGG.', '.GGKKKKKKGG.',
    '..GGGGGGGG..', '...SSSSSS...', '..SSSYYSSS..', '.GSSSYYSSSG.',
    '...SSSSSS...', '...SS..SS...', '..GGG..GGG..',
  ],
  'Fox ranger': [
    '.O........O.', '.OO......OO.', '.OOOOOOOOOO.', '.OKOOOOOOKO.',
    '.WWOOKKOOWW.', '..WWWWWWWW..', '...TTTTTT...', '..TTBBBBTT..',
    '.OTTTTTTTTO.', '...TT..TT...', '..BBB..BBB..',
  ],
  'Tin robot': [
    '.....R......', '.....K......', '..MMMMMMMM..', '..MCCMMCCM..',
    '..MMMMMMMM..', '...KKKKKK...', '.MMMMYYMMMM.', '.M.MMYYMM.M.',
    '.K.MMMMMM.K.', '...MM..MM...', '..KKK..KKK..',
  ],
}

function Sprite({ name, rows }) {
  return (
    <svg className="hero" viewBox="0 0 12 11" shapeRendering="crispEdges" role="img" aria-label={name}>
      {rows.flatMap((row, y) =>
        [...row].map((c, x) =>
          c === '.' ? null : (
            <rect key={`${x}-${y}`} x={x} y={y} width="1" height="1" fill={COLORS[c]} />
          )
        )
      )}
    </svg>
  )
}

export default function PixelHeroes() {
  return (
    <div className="arena">
      {Object.entries(HEROES).map(([name, rows]) => (
        <Sprite key={name} name={name} rows={rows} />
      ))}
      <span className="ball" aria-hidden="true" />
    </div>
  )
}