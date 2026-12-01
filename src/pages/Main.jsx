import PortalCard from '../components/PortalCard.jsx';
import Section from '../components/Section.jsx';
import { EditableImage, EditableText } from '../components/Editable.jsx';
import useBodyBackground from '../hooks/useBodyBackground.js';
import './Main.css';

const small = { width: '18vw' };

// Images in the side rows are letterboxed; videos/embeds fill the card width.
const rowMediaStyle = (card) =>
  card.mediaType === 'image' ? { width: '100%', objectFit: 'contain' } : card.mediaType === 'youtube' ? { width: '100%' } : undefined;

const rowCard = (card) => (
  <div key={card.id} className="basis-1/3 flex justify-center">
    <PortalCard card={card} className="h-40" style={small} mediaStyle={rowMediaStyle(card)} />
  </div>
);

export default function Main({ data }) {
  useBodyBackground(data.background);

  return (
    <div className="main-layout">
      <div className="headerContainer">
        <EditableImage field="leftLogo" src={data.leftLogo} alt="" />
        <div>
          <EditableText as="h2" field="subtitle" value={data.subtitle} />
        </div>
        <EditableImage field="rightLogo" src={data.rightLogo} alt="" />
      </div>

      <div className="h-screen flex flex-col">
        <Section sectionKey="topRow" cards={data.topRow} className="flex flex-row">
          {rowCard}
        </Section>

        <div className="flex flex-row justify-center">
          <Section
            sectionKey="center"
            cards={data.center}
            className="basis-1/3 flex justify-center shadow-[0_35px_60px_-15px_rgba(0,0,0,0.3)]"
          >
            {(card) => (
              <PortalCard
                key={card.id}
                card={card}
                className="h-[30vh] w-[30vw]"
                style={{ height: '30vh' }}
                mediaStyle={{ width: '100%', height: '30vh' }}
              />
            )}
          </Section>
        </div>

        <Section sectionKey="bottomRow" cards={data.bottomRow} className="flex flex-row">
          {rowCard}
        </Section>
      </div>
    </div>
  );
}
