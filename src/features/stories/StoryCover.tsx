import { useState } from "react";
import { BookOpen } from "lucide-react";
import { centeredCover, type Story } from "./storyService";

const coverDate = new Intl.DateTimeFormat(undefined, { day: "numeric", month: "long", year: "numeric" });

function dateLabel(start: string | null, end: string | null) {
  if (!start) return null;
  const from = new Date(`${start}T12:00:00`);
  if (!end || end === start) return coverDate.format(from);
  return coverDate.formatRange(from, new Date(`${end}T12:00:00`));
}

export default function StoryCover({ story, image }: { story: Story; image?: string }) {
  const [failed, setFailed] = useState<string>();
  const showImage = !!image && failed !== image;
  const { x, y } = story.cover?.position ?? centeredCover;
  const date = dateLabel(story.starts_on, story.ends_on);
  return <div className={`relative isolate flex flex-col justify-end overflow-hidden rounded-2xl ${showImage
    ? "aspect-[6/7] bg-neutral-800 text-white"
    : "bg-movenotes-primary/10 text-movenotes-text"}`}>
    {showImage && <>
      <img src={image} alt="" loading="lazy" decoding="async" className="absolute inset-0 -z-20 h-full w-full object-cover"
        style={{ objectPosition: `${x}% ${y}%` }} onError={() => setFailed(image)} />
      <div className="absolute inset-x-0 bottom-0 -z-10 h-2/3 bg-gradient-to-t from-black/90 via-black/45 to-transparent" />
    </>}
    <div className="space-y-1 px-5 pb-5 pt-4 sm:px-6 sm:pb-6">
      {!showImage && <BookOpen size={23} strokeWidth={1.5} aria-hidden />}
      <h2 className="break-words font-playfair text-3xl font-medium italic leading-tight">{story.title}</h2>
      {date && <p className="text-sm not-italic">{date}</p>}
    </div>
  </div>;
}
