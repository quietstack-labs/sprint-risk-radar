import React, { useEffect, useState } from 'react';
import ForgeReconciler, { Inline, Lozenge, SectionMessage, Spinner, Stack, Strong, Text } from '@forge/react';
import { invoke } from '@forge/bridge';

const LEVEL_APPEARANCE = { low: 'success', medium: 'moved', high: 'removed' };

const IssueRisk = () => {
  const [state, setState] = useState({ loading: true });

  useEffect(() => {
    invoke('explainIssueRisk', {})
      .then((res) => setState({ loading: false, ...res }))
      .catch(() => setState({ loading: false, ok: false, error: 'Could not reach the app backend.' }));
  }, []);

  if (state.loading) return <Spinner label="Checking this issue" />;
  if (!state.ok) {
    return (
      <SectionMessage appearance="error" title="Analysis failed">
        <Text>{state.error}</Text>
      </SectionMessage>
    );
  }
  const r = state.result;
  if (!r.found) return <Text>{r.explanation}</Text>;
  return (
    <Stack space="space.100">
      <Inline space="space.100" alignBlock="center">
        <Lozenge appearance={LEVEL_APPEARANCE[r.level]} isBold>{`${r.level} risk`}</Lozenge>
        <Text>{`Sprint score ${r.sprintScore}/100`}</Text>
      </Inline>
      <Text>{r.explanation}</Text>
      {r.actions.map((a) => (
        <Text key={a}>
          <Strong>Do next: </Strong>
          {a}
        </Text>
      ))}
      {r.facts.map((f) => (
        <Text key={f}>{f}</Text>
      ))}
    </Stack>
  );
};

ForgeReconciler.render(
  <React.StrictMode>
    <IssueRisk />
  </React.StrictMode>
);
