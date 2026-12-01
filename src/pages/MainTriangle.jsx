import PortalCard from '../components/PortalCard.jsx';
import Section from '../components/Section.jsx';
import { EditableImage } from '../components/Editable.jsx';
import useBodyBackground from '../hooks/useBodyBackground.js';
import './Main.css';

const topCard = { width: '18vw', height: '28vh' };
const bottomCard = { width: '30vw', minWidth: '150px', height: '28vh' };

const bottomMediaStyle = (card) =>
  card.mediaType === 'image' ? { width: '100%', objectFit: 'contain' } : { width: '100%' };

export default function MainTriangle({ data }) {
  useBodyBackground(data.background);

  return (
    <div className="main-layout">
      <div className="h-screen flex flex-col">
        {/* Logos + centre card */}
        <div className="flex flex-row justify-center">
          <div className="basis-1/3 flex justify-center">
            <div className="h-[20vh] w-[23vw] justify-center">
              <EditableImage field="leftLogo" src={data.leftLogo} alt="" className="h-48 mt-8 ml-16" />
            </div>
          </div>
          <Section
            sectionKey="center"
            cards={data.center}
            className="basis-1/3 flex justify-center shadow-[0_35px_60px_-15px_rgba(0,0,0,0.3)]"
          >
            {(card) => (
              <PortalCard
                key={card.id}
                card={card}
                className="h-[28vh] w-[30vw]"
                style={{ height: '28vh' }}
                mediaStyle={{ width: '100%', height: '28vh' }}
              />
            )}
          </Section>
          <div className="basis-1/3 flex justify-center">
            <div className="h-[20vh] w-[23vw]">
              <EditableImage field="rightLogo" src={data.rightLogo} alt="" className="h-48 mt-8 rounded-lg" />
            </div>
          </div>
        </div>

        <Section sectionKey="topRow" cards={data.topRow} className="flex flex-row justify-center">
          {(card) => (
            <div key={card.id} className="basis-1/3 flex justify-center">
              <PortalCard card={card} style={topCard} />
            </div>
          )}
        </Section>

        <Section sectionKey="bottomRow" cards={data.bottomRow} className="flex flex-row justify-center flex-nowrap w-full overflow-x-auto">
          {(card) => (
            <div key={card.id} className="basis-1/3 flex justify-center">
              <PortalCard card={card} style={bottomCard} mediaStyle={bottomMediaStyle(card)} />
            </div>
          )}
        </Section>
      </div>
    </div>
  );
}
