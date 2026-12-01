import PortalCard from '../components/PortalCard.jsx';
import Section from '../components/Section.jsx';
import { EditableImage, EditableText } from '../components/Editable.jsx';
import useBodyBackground from '../hooks/useBodyBackground.js';
import './Home.css';

export default function Home({ data }) {
  useBodyBackground(data.background);

  return (
    <div className="home">
      <div className="headerContainer">
        <EditableImage field="leftLogo" src={data.leftLogo} alt="" />
        <div style={{ textAlign: 'center' }}>
          <EditableText as="h1" field="title" value={data.title} />
          <EditableText as="h2" field="subtitle" value={data.subtitle} />
        </div>
        <EditableImage field="rightLogo" src={data.rightLogo} alt="" />
      </div>

      <Section sectionKey="cards" cards={data.cards} className="listOfCards">
        {(card) =>
          card.mediaType === 'youtube' ? (
            <PortalCard key={card.id} card={card} style={{ width: '22vw' }} mediaStyle={{ width: '28vw', height: '90%' }} />
          ) : (
            <PortalCard key={card.id} card={card} />
          )
        }
      </Section>
    </div>
  );
}
