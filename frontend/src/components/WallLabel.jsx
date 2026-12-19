// The caption under an artwork, set like a museum wall label: the title in
// italics (the convention for artwork titles), then the artist and date.
export default function WallLabel({ title, artist, date }) {
  return (
    <div className="space-y-0.5">
      <p className="font-serif text-[1.0625rem] leading-snug italic">{title}</p>
      <p className="text-[0.875rem] leading-snug">{artist}</p>
      {date && <p className="text-[0.8125rem] leading-snug text-graphite">{date}</p>}
    </div>
  )
}
