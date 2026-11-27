import React, { useEffect, useState } from 'react';
import ForgeReconciler, {
  Badge,
  Box,
  Button,
  DynamicTable,
  Heading,
  Inline,
  Lozenge,
  ProgressBar,
  SectionMessage,
  Spinner,
  Stack,
  Strong,
  Text,
  xcss,
} from '@forge/react';
import { invoke } from '@forge/bridge';

const LEVEL_APPEARANCE = { low: 'success', moderate: 'inprogress', high: 'moved', critical: 'removed' };
const SEVERITY_APPEARANCE = { high: 'removed', medium: 'moved', low: 'default' };

const cardStyle = xcss({
  padding: 'space.200',
  borderRadius: 'radius.medium',
  borderColor: 'color.border',
  borderWidth: 'border.width',
  borderStyle: 'solid',
});

function ScoreCard({ report }) {
  return (
    <Box xcss={cardStyle}>
      <Stack space="space.100">
        <Inline space="space.200" alignBlock="center">
          <Heading as="h2" size="large">{`Risk score ${report.score}/100`}</Heading>
          <Lozenge appearance={LEVEL_APPEARANCE[report.level]} isBold>
            {report.level}
          </Lozenge>
        </Inline>
        <ProgressBar value={report.score / 100} appearance={report.score >= 50 ? 'default' : 'success'} />
        <Text>{report.summary}</Text>
        <Text>
          {report.sprint
            ? `Sprint: ${report.sprint.name} · ${report.stats.openIssues} open / ${report.stats.totalIssues} issues`
            : `No active sprint found: analysing open project issues (${report.stats.openIssues}).`}
        </Text>
      </Stack>
    </Box>
  );
}

function Breakdown({ breakdown }) {
  const rows = breakdown.map((b) => ({
    key: b.category,
    cells: [
      { key: 'label', content: b.label },
      { key: 'count', content: <Badge>{b.count}</Badge> },
      { key: 'score', content: `${b.contribution} / ${b.max}` },
    ],
  }));
  return (
    <DynamicTable
      caption="Score breakdown"
      head={{ cells: [{ key: 'label', content: 'Signal' }, { key: 'count', content: 'Findings' }, { key: 'score', content: 'Points' }] }}
      rows={rows}
    />
  );
}

function RiskList({ risks }) {
  if (risks.length === 0) {
    return (
      <SectionMessage appearance="success" title="No delivery risks detected">
        <Text>Nothing stale, blocked or overloaded right now.</Text>
      </SectionMessage>
    );
  }
  return (
    <Stack space="space.150">
      {risks.map((r) => (
        <Box key={r.id} xcss={cardStyle}>
          <Stack space="space.050">
            <Inline space="space.100" alignBlock="center">
              <Lozenge appearance={SEVERITY_APPEARANCE[r.severity]}>{r.severity}</Lozenge>
              <Strong>{r.title}</Strong>
            </Inline>
            <Text>{r.explanation}</Text>
            <Text>
              <Strong>Do next: </Strong>
              {r.action}
            </Text>
          </Stack>
        </Box>
      ))}
    </Stack>
  );
}

function Rebalance({ rebalance }) {
  if (!rebalance || rebalance.moves.length === 0) return <Text>{rebalance ? rebalance.note : ''}</Text>;
  const rows = rebalance.moves.map((m) => ({
    key: m.issueKey,
    cells: [
      { key: 'issue', content: m.issueKey },
      { key: 'from', content: m.from ? m.from.displayName : 'Unassigned' },
      { key: 'to', content: m.to.displayName },
      { key: 'why', content: m.reason },
    ],
  }));
  return (
    <DynamicTable
      caption="Suggested rebalance (nothing is changed automatically)"
      head={{
        cells: [
          { key: 'issue', content: 'Issue' },
          { key: 'from', content: 'From' },
          { key: 'to', content: 'To' },
          { key: 'why', content: 'Why' },
        ],
      }}
      rows={rows}
    />
  );
}

const App = () => {
  const [state, setState] = useState({ loading: true });

  const load = () => {
    setState({ loading: true });
    invoke('getSprintRisk', {})
      .then((res) => setState({ loading: false, ...res }))
      .catch(() => setState({ loading: false, ok: false, error: 'Could not reach the app backend.' }));
  };

  useEffect(load, []);

  if (state.loading) return <Spinner label="Scanning sprint for delivery risk" />;
  if (!state.ok) {
    return (
      <SectionMessage appearance="error" title="Analysis failed">
        <Text>{state.error}</Text>
      </SectionMessage>
    );
  }
  const { report } = state;
  return (
    <Stack space="space.300">
      <ScoreCard report={report} />
      <Heading as="h3" size="small">Top actions</Heading>
      <Stack space="space.050">
        {report.actions.map((a, i) => (
          <Text key={a}>{`${i + 1}. ${a}`}</Text>
        ))}
      </Stack>
      <Heading as="h3" size="small">Risks</Heading>
      <RiskList risks={report.risks} />
      <Heading as="h3" size="small">Rebalance</Heading>
      <Rebalance rebalance={report.rebalance} />
      <Breakdown breakdown={report.breakdown} />
      <Inline space="space.100" alignBlock="center">
        <Button onClick={load}>Re-scan</Button>
        <Text>{`Generated ${report.generatedAt}`}</Text>
      </Inline>
    </Stack>
  );
};

ForgeReconciler.render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
