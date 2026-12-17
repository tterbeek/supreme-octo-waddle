import { useState, type CSSProperties } from "react";
import { centeredCover, type Story } from "./storyService";
import { openingLayout } from "./storyReaderLayout";

const dateFormat = new Intl.DateTimeFormat(undefined, { day: "numeric", month: "long", year: "numeric" });

export default function StoryOpening({ story, image, companion, onOpen, onOpenCompanion, onImageError }: {
  story: Story; image?: string; companion?: string; onOpen?: () => void; onOpenCompanion?: () => void; onImageError: () => void;
}) {
  const [orientation, setOrientation] = useState<"portrait" | "landscape">();
  const [aspect, setAspect] = useState(0.75);
  const [companionFailed, setCompanionFailed] = useState(false);
  const layout = openingLayout(orientation, !!image, !!companion && !companionFailed);
  const start = story.starts_on ? new Date(`${story.starts_on}T12:00:00`) : null;
  const end = story.ends_on ? new Date(`${story.ends_on}T12:00:00`) : start;
  const date = start && end ? dateFormat.formatRange(start, end) : null;
  const { x, y } = story.cover?.position ?? centeredCover;
  return <header className={`mn-story-opening mn-story-opening-${layout}`}
    style={{ "--story-photo-ratio": aspect } as CSSProperties}>
    {image && <div className="mn-story-opening-photos">
      <button type="button" aria-label="Open cover photograph" onClick={onOpen}>
        <img src={image} alt="" style={{objectPosition: `${x}% ${y}%`}} onError={onImageError}
          onLoad={event => {
            const photo = event.currentTarget;
            setAspect(photo.naturalWidth / photo.naturalHeight);
            setOrientation(photo.naturalHeight > photo.naturalWidth ? "portrait" : "landscape");
          }} />
      </button>
      {layout === "pair" && <button type="button" aria-label="Open second opening photograph" onClick={onOpenCompanion}>
        <img src={companion} alt="" onError={() => setCompanionFailed(true)} />
      </button>}
    </div>}
    <div className="mn-story-opening-caption">
      <h1 className="break-words font-playfair text-4xl font-medium italic leading-tight sm:text-6xl">{story.title}</h1>
      {date && <p className="mt-2 text-sm not-italic sm:text-base">{date}</p>}
    </div>
  </header>;
}
