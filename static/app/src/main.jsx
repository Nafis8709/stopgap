import React, { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { view } from '@forge/bridge';
import App from './App.jsx';
import IssuePanel from './IssuePanel.jsx';
import './styles.css';

function Root() {
  const [context, setContext] = useState(null);
  useEffect(() => {
    view.theme.enable().catch(() => {});
    view.getContext().then(setContext);
  }, []);
  if (!context) return null;
  return context.extension?.type === 'jira:issueContext' ? <IssuePanel issueId={String(context.extension.issue.id)} /> : <App />;
}

createRoot(document.getElementById('root')).render(<Root />);
