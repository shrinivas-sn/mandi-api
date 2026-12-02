import React from 'react';
import { Routes, Route, Link } from 'react-router-dom';
import Navbar from './components/Navbar';
import HomePage from './pages/HomePage';
import PlaygroundPage from './pages/PlaygroundPage';
import DocsPage from './pages/DocsPage';
import StatusPage from './pages/StatusPage';
import AboutPage from './pages/AboutPage';
import NotFoundPage from './pages/NotFoundPage';
import BlogIndexPage from './pages/blog/BlogIndexPage';
import BlogPostPage from './pages/blog/BlogPostPage';
import { ROUTES } from './routes';
import identity from './content/identity.json';

const PAGE_COMPONENTS = {
  '/': HomePage,
  '/playground': PlaygroundPage,
  '/docs': DocsPage,
  '/about': AboutPage,
  '/status': StatusPage
};

export default function App() {
  const { person, project } = identity;

  return (
    <div style={{ minHeight: '100dvh', display: 'flex', flexDirection: 'column' }}>
      <Navbar />

      <main className="container" style={{ flex: 1, paddingBottom: '4rem' }}>
        <Routes>
          {ROUTES.map(({ path }) => {
            const Component = PAGE_COMPONENTS[path];
            return <Route key={path} path={path} element={<Component />} />;
          })}
          <Route path="/blog" element={<BlogIndexPage />} />
          <Route path="/blog/:slug" element={<BlogPostPage />} />
          <Route path="*" element={<NotFoundPage />} />
        </Routes>
      </main>

      <footer className="site-footer">
        <div className="container footer-grid">
          <div>
            <p className="footer-byline">
              {`${project.name} · Built and maintained by `}
              <a href={person.url} target="_blank" rel="noopener noreferrer">
                {person.name}
              </a>
            </p>
            <p className="footer-source">
              {`Source: ${project.sourceName} (${project.sourceLicense}).`}
            </p>
          </div>

          <nav aria-label="Footer navigation" className="footer-nav">
            <Link to="/docs">Docs</Link>
            <Link to="/playground">Playground</Link>
            <Link to="/blog">Blog</Link>
            <Link to="/about">About &amp; Contact</Link>
            <Link to="/status">Status</Link>
            <a href={project.repo} target="_blank" rel="noopener noreferrer">GitHub</a>
            <a href="/llms.txt">llms.txt</a>
            <a href="/openapi.json">OpenAPI</a>
          </nav>
        </div>
      </footer>
    </div>
  );
}
