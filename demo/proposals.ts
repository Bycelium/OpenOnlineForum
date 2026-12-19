import type { Format } from '../src/open_forum/model.ts'

interface ProposalTemplate {
  title: string
  description: string
}

export const proposals: Record<Format, ProposalTemplate[]> = {
  talk: [
    {
      title: 'What happened after the correction?',
      description: 'Trace a corrected paper through its citations and look at where readers first encounter the correction.',
    },
    {
      title: 'Credit for replicating a result',
      description: 'Compare the time it takes to reproduce a published finding with the evidence of contribution a hiring committee can see.',
    },
    {
      title: 'Counting the work behind shared datasets',
      description: 'Follow the people who curate a dataset through reuses and revisions, and see which contributions stay visible.',
    },
    {
      title: 'How an abandoned hypothesis shaped the next study',
      description: 'Reconstruct a sequence of inconclusive studies and the practical changes each team made when it saw the previous results.',
    },
    {
      title: 'What changes when protocols are public?',
      description: 'Compare how teams interpret the same finding when a dated protocol is available alongside the published methods.',
    },
    {
      title: 'Career credit for maintaining research software',
      description: 'Examine how software maintenance appears in contributions, grant reports, and promotion dossiers.',
    },
  ],
  panel: [
    {
      title: 'Who should pay for replication?',
      description: 'Compare the responsibilities of funders, journals, and teams that rely on influential findings.',
    },
    {
      title: 'Putting peer review on the record',
      description: 'Discuss which parts of the review process should be public and what support reviewers need when their names are visible.',
    },
    {
      title: 'Rewarding honest changes of mind',
      description: 'Discuss what journals and hiring committees can do when a research team publicly revises a conclusion.',
    },
    {
      title: 'Shared infrastructure as scholarly work',
      description: 'Compare how labs, universities, and funders recognize the people who maintain instruments and repositories.',
    },
    {
      title: 'Designing small grants around completed work',
      description: 'Consider what evidence funders can use to assess a finished contribution without favoring groups with spare resources.',
    },
    {
      title: 'Whose contributions appear on the paper?',
      description: 'Discuss how researchers can describe community, technical, and methodological contributions in ways a reader can verify.',
    },
  ],
  workshop: [
    {
      title: 'Write a useful replication report',
      description: 'Practice describing where a result did and did not replicate and what evidence a follow-up team would need.',
    },
    {
      title: 'Map the work behind a paper',
      description: 'Use a sample project to write contribution statements for everyone involved, including people who joined after publication.',
    },
    {
      title: 'Build a grant rubric for open methods',
      description: 'Draft and test a short assessment rubric using anonymized examples of protocols, code, and documentation.',
    },
    {
      title: 'Make a null result reusable',
      description: 'Bring a mock study and document the conditions, measurements, and uncertainty that a later team would need.',
    },
    {
      title: 'Turn a review thread into a research agenda',
      description: 'Work through a review exchange and write a short account of the evidence already checked and the questions still open.',
    },
    {
      title: 'Create a maintenance plan for a research tool',
      description: 'Estimate the work needed to keep a research tool usable and draft roles and credit for the people maintaining it.',
    },
  ],
  poster: [
    {
      title: 'Where software citations lose their authors',
      description: 'Inspect examples of software references that preserve or lose the people and versions behind the code.',
    },
    {
      title: 'Reading the history of a living literature review',
      description: 'Explore a revision timeline showing how new evidence, corrections, and feedback changed a review.',
    },
    {
      title: 'Behind the numbers on replication costs',
      description: 'Compare a draft budget with the labor and materials reported by teams doing comparable replication work.',
    },
    {
      title: 'Crediting curators in a public dataset',
      description: 'Review examples of a dataset credit record across collection, cleaning, documentation, and reuse.',
    },
    {
      title: 'Finding unpublished protocols',
      description: 'See how a team traced study protocols across repository records, publication supplements, and references.',
    },
    {
      title: 'How corrections travel between databases',
      description: 'Compare how bibliographic databases display the same set of corrections and which links readers can follow.',
    },
  ],
}
