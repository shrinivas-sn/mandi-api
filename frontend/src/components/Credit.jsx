import { useLocation } from 'react-router-dom';
import identity from '../content/identity.json';

// Docs and About: how to credit the API. About also shows the credited image.
export default function Credit() {
  const { pathname } = useLocation();
  const { person, project } = identity;
  const about = pathname === '/about';
  if (!about && pathname !== '/docs') return null;

  return (
    <section className="container related-apis credit" aria-labelledby="credit-title">
      <h2 id="credit-title">Credit this API</h2>
      <p>The API is free. If you use it, please credit it with this line:</p>
      <p style={{ overflowWrap: 'anywhere' }}>
        <code>{`Data from ${project.name} (${project.portal}) by ${person.name}.`}</code>
      </p>
      {about ? (
        <figure style={{ margin: '1rem 0 0', maxWidth: '40rem' }}>
          <img
            src="/api-card.png"
            width="1200"
            height="690"
            loading="lazy"
            alt={`${project.name} by ${person.name}`}
            style={{ display: 'block', width: '100%', height: 'auto', border: '1px solid rgba(128,128,128,0.35)' }}
          />
          <figcaption>{`${project.name}, built by ${person.name}.`}</figcaption>
        </figure>
      ) : null}
    </section>
  );
}
