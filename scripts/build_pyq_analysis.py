"""Build PYQ data (coursework/papers.json) and analysis pages for MPC-003, MPCE-031, MPCE-032 and MPCE-033,
and (through scripts/pyq_bapch.py) for the BAPCH courses BPCC-101 to BPCC-108, BPCC-112 to BPCC-114.

Usage: python3 -I scripts/build_pyq_analysis.py [CODE ...]   (no codes: every course)

Inputs (git-ignored, produced in lane/pyq2):
  _lane_papers/pyq2/<CODE>_final.json  verified papers with question text, units and model-written labels
  _lane_papers/text/<CODE>_<month><year>.txt  text layer of each official paper (used for the printed scheme)

Question text was copied from each paper's text layer by local models and checked word for word.
Units were proposed by two local models (gpt-oss:20b, qwen3:14b) and settled by Claude review against
the block PDFs. This script applies the unit changes listed in REMAP (checked against the
block text) and keeps the hand-reviewed Dec 2023 / Jun 2025 maps of the
MPCE courses. Labels are normalised and the ones listed in LABELS are rewritten after review.
MPC-001/MPC-002 pages were built by an earlier scratch generator and are not touched here.
"""
import json
import math
import re
from html import escape
from pathlib import Path
import sys

sys.path.insert(0, str(Path(__file__).resolve().parent))
import pyq_layout  # noqa: E402
import pyq_bapch as bapch  # noqa: E402  BAPCH courses (structure-only programme); see that module

ROOT = Path(__file__).resolve().parents[1]
LANE = ROOT / '_lane_papers'

COURSES = {
    'MPC-003': dict(folder='MPC 003 - Personality', file='MPC003_PYQ_Analysis.html', dash='MPC003_Dashboard.html', key='m003',
                    extra='Practise writing answers in the <a href="MPC003_PYQ_Answers.html">MPC-003 answer bank</a>.'),
    'MPCE-031': dict(folder='MPCE 031 - Organisational Behaviour', file='MPCE031_PYQ_Analysis.html', dash='MPCE031_Dashboard.html', key='mpce031'),
    'MPCE-032': dict(folder='MPCE 032 - Human Resource Development', file='MPCE032_PYQ_Analysis.html', dash='MPCE032_Dashboard.html', key='mpce032'),
    'MPCE-033': dict(folder='MPCE 033 - Organisational Development', file='MPCE033_PYQ_Analysis.html', dash='MPCE033_Dashboard.html', key='mpce033'),
}
# Papers whose topic maps were hand-reviewed earlier (labels and units kept as they are).
REVIEWED = {('MPCE-031', 'dec-2023'), ('MPCE-031', 'jun-2025'), ('MPCE-032', 'dec-2023'), ('MPCE-032', 'jun-2025'),
            ('MPCE-033', 'dec-2023'), ('MPCE-033', 'jun-2025')}

MONTH = {'jun': 6, 'dec': 12}
LONG = {'jun': 'June', 'dec': 'December'}
SHORT = {'jun': 'Jun', 'dec': 'Dec'}

# Unit tags changed after a second Claude check against the block text. Both local models had tagged these one unit off
# (the heading lists include the next unit's preview), or tagged identical questions inconsistently. (code, paper, n): (unit, evidence)
REMAP = {
    ('MPC-003', 'dec-2015', 4): ('b1u3', 'b1u3 3.3.2 Projective Techniques; 3.3.3 Classification of Projective Techniques; examples in 3.4.4 The Rorscha'),
    ('MPC-003', 'dec-2018', 4): ('b4u2', 'b4u2 2.4 Projective Techniques; 2.4.2 Strengths and Weaknesses of Projective Techniques'),
    ('MPC-003', 'dec-2020', 1): ('b4u2', "b4u2 2.4.1 Classification of Projective Techniques (Lindzey's five categories: association, construction, comp"),
    ('MPC-003', 'jun-2024', 7): ('b1u3', 'b1u3 3.4 Ink Blot Techniques; 3.4.4 The Rorschach Inkblot Test; 3.4.5 The Holtzman Inkblot Test'),
    ('MPC-003', 'jun-2026', 3): ('b4u4', 'b4u4 4.3 Ink Blot Tests; 4.3.1 Rorschach Psychodiagnostic Test; 4.3.2 Holtz Ink Blot Test'),
    ('MPC-003', 'jun-2026', 10): ('b1u3', 'b1u3 3.4.8 Limitations of the Projective Tests'),
    ('MPC-003', 'jun-2013', 4): ('b3u3', 'b3u3 3.4 Ayurvedic Body Types (Doshas)'),
    ('MPC-003', 'jun-2017', 12): ('b3u3', 'b3u3 3.4 Ayurvedic Body Types (Doshas)'),
    ('MPC-003', 'dec-2019', 12): ('b3u3', 'b3u3 3.4 Ayurvedic Body Types (Doshas)'),
    ('MPC-003', 'dec-2022', 1): ('b1u2', "b1u2 2.3.4 Guilford's Trait Theory"),
    ('MPC-003', 'dec-2025', 5): ('b1u2', "b1u2 2.3.4 Guilford's Trait Theory"),
    ('MPCE-032', 'dec-2015', 5): ('b1u4', 'b1u4 4.2.6 Apprenticeship Training'),
    ('MPCE-032', 'dec-2015', 10): ('b1u4', 'b1u4 4.4.2 Voice Training'),
    ('MPCE-032', 'jun-2018', 5): ('b1u3', 'b1u3 3.6 Creativity in Organisation; 3.6.1 The Creative Individual; 3.6.2 Enhancing Creativity in Organisation'),
    ('MPCE-032', 'jun-2019', 9): ('b1u4', 'b1u4 4.8 Time Management (4.8.1-4.8.7, e.g. 4.8.4 Schedule Your Time Appropriately, 4.8.7 Manage External Time'),
    ('MPCE-032', 'jun-2024', 5): ('b1u3', 'b1u3 3.5 Perception in Organisations; 3.5.2 Perception and Attributes'),
    ('MPCE-033', 'jun-2018', 10): ('b1u4', 'b1u4 4.2 First Order Change in Organisational Development'),
    ('MPCE-033', 'dec-2019', 12): ('b1u4', 'b1u4 4.7 Job Design; 4.7.1 Human Relations Approach'),
    ('MPCE-033', 'dec-2022', 6): ('b1u4', 'action research and its major theories: Block 1 Unit 4 (4.3.1), same question as Dec 2018 Q5'),
    ('MPCE-033', 'jun-2026', 7): ('b1u4', 'participative management and its benefits: Block 1 Unit 4 (4.8, 4.8.1), same question as Jun 2018 Q5'),
    ('MPC-003', 'dec-2015', 1): ('b1u4', 'consistency: Block 1 Unit 4, 4.2 Genes and Personality (4.2.1-4.2.7: nature vs nurture, twin studies, family studies). B'),
    ('MPCE-031', 'jun-2025', 10): ('b2u2', 'consistency: Block 2 Unit 2, 2.6 Importance of Motivation in Organisations. Block 4 Unit 3 has no importance section (3.'),  # hand-reviewed paper, clearly wrong
    ('MPCE-031', 'jun-2022', 1): ('b1u1', 'consistency: Block 1 Unit 1, 1.6 Scope of Organisational Psychology (1.6.1-1.6.8); 1.5 Organisational Psychology and Org'),
    ('MPCE-031', 'dec-2025', 10): ('b2u3', "consistency: Block 2 Unit 3, 3.5 Reinforcement Theory, with its own sub-heading 'Managerial implications of reinforcemen"),
    ('MPCE-031', 'dec-2021', 11): ('b2u2', 'consistency: Block 2 Unit 2, 2.4.1 Primary and Secondary Motives: one section that sets the two side by side (unlearned '),
    ('MPCE-031', 'dec-2018', 7): ('b2u2', 'consistency: Block 2 Unit 2, 2.4.1 Primary and Secondary Motives: one section that sets the two side by side (unlearned '),
    ('MPCE-032', 'jun-2019', 7): ('b2u4', 'consistency: Block 2 Unit 4 (Globalisation and Changing ...), 4.7 Future Role of HR Professionals. The unit objectives i'),
    ('MPCE-033', 'jun-2026', 1): ('b1u2', 'consistency: Block 1 Unit 2 (Foundations of OD), 2.3 Characteristics of Organisational Development (2.3.1-2.3.7). Block '),
    ('MPCE-033', 'jun-2012', 2): ('b1u4', 'consistency: Block 1 Unit 4, 4.8 Participative Management, 4.8.1 Benefits of Participative Management. Block 2 Unit 1 me'),
    ('MPCE-033', 'dec-2025', 7): ('b1u4', "consistency: Block 1 Unit 4, 4.3 Action Research, 4.3.1 Major Theories of Action Research. ('memories' in the paper is a"),
    ('MPCE-033', 'jun-2016', 1): ('b1u2', "consistency: Block 1 Unit 2 (Foundations of OD), 2.2 Nature of Organisational Development. Block 1 Unit 1 has no 'nature"),
    ('MPCE-033', 'dec-2012', 1): ('b1u2', "consistency: Block 1 Unit 2 (Foundations of OD), 2.2 Nature of Organisational Development. Block 1 Unit 1 has no 'nature"),
}
# Kept for the page note; nothing is left unmapped for this reason now.
IMPOSSIBLE = {}

# Notes printed on the page about individual papers.
PAPER_NOTES = {
    ('MPCE-033', 'jun-2020'): 'June 2020 prints its last Section C question as “13.” although there is no question 12; it is counted here as Q12.',
    ('MPCE-033', 'jun-2019'): 'June 2019 does not number its three Section C short notes; they are counted as Q10–Q12 in printed order.',
    ('MPCE-033', 'dec-2020'): 'December 2020 prints “Answer any five” for Section B, which has five questions; the marks are 6 per question as on other papers.',
    ('MPCE-032', 'jun-2020'): 'June 2020 prints “6 + 5” against Q2 in its text layer while the section is marked 2 × 10 = 20; Q2 is counted as a 10-mark question.',
}

# Reviewed labels: "<paper id> <question n>|<label>". Others are normalised from the model labels.
LABELS = {
'MPC-003': '''
dec-2011 2|Relationship between genes and personality
dec-2011 9|Behavioural assessment: characteristics and assumptions
dec-2011 10|Short notes: apperceptive test; classical conditioning principles; personality profile
jun-2012 2|Allport's trait theory of personality
jun-2012 6|Sheldon's somatotype personality
jun-2012 7|Neurophysiological basis of traits and types
jun-2013 10|Carl Rogers' theory of personality
jun-2014 2|Trait and type theories; Allport versus Cattell
jun-2014 3|The person-situation controversy in detail
jun-2014 7|Neurophysiology of neuroticism, extraversion and psychoticism
dec-2014 4|Patterns of neurotic needs in Horney
dec-2014 7|Significance of Allport's concept of proprium
dec-2014 8|Purpose of personality testing; observation method
jun-2015 1|Defining personality; issues in theoretical models
jun-2015 10|Short note on cardinal traits
jun-2015 11|Short note on self-efficacy
dec-2015 4|Projective techniques with suitable examples
dec-2015 7|Description of various defense mechanisms
dec-2015 10|Short note on secondary traits
dec-2015 11|Short note on vicarious learning
dec-2015 12|Short note on apperception
jun-2016 1|Defining personality; the Five Factor Model
jun-2016 5|Body build and homeostasis as biological factors
jun-2016 10|Short note on arousal theory
jun-2016 11|Short note on aversive stimuli
dec-2016 7|Skinner's operant behaviour; schedules of reinforcement
dec-2016 10|Short note on the Thematic Apperception Test
dec-2016 11|Short note on defense mechanisms
dec-2016 12|Short note on self-report inventory
jun-2017 1|Defining personality; Eysenck's type-trait hierarchy
jun-2017 3|Allport: functional autonomy and psychological maturity
jun-2017 8|Projective techniques and Lindzey's classification
jun-2017 10|Surface traits and source traits
jun-2017 11|Short note on defense mechanisms
dec-2017 1|Defining personality; Allport's trait approach
dec-2017 4|Self-report inventories: avoiding faking and weaknesses
dec-2017 5|Elucidating the Five Factor Model
dec-2017 6|Personification; Sullivan's developmental epochs
dec-2017 7|Principles of observational learning
dec-2017 9|Interview method: strengths and weaknesses
dec-2017 10|Short note on the Thematic Apperception Test
dec-2017 11|Short note on reciprocal determinism
dec-2017 12|Short note on validity
jun-2018 1|Personality concept; emotional and intellectual determinants
jun-2018 3|Cattell's personality formula and trait categories
jun-2018 4|Technical criteria in testing and measurement
jun-2018 7|Maslow's characteristics of self-actualisers
jun-2018 8|Allport's concept of the proprium
jun-2018 9|Taking in personality inventories (wording as printed)
jun-2018 10|Short note on the Thematic Apperception Test
jun-2018 11|Deficiency needs and growth needs
jun-2018 12|Strengths and weaknesses of interview method
dec-2018 4|Projective techniques: strengths and weaknesses
dec-2018 7|Observational learning principles; evaluating Bandura's theory
dec-2018 10|Short note on infant shyness
jun-2019 1|Aims of assessment; projective techniques as method
jun-2019 4|Eysenck's theory of personality
jun-2019 6|Behavioural assessment: characteristics and assumptions
jun-2019 7|Overcoming faking and weaknesses of self-report tests
jun-2019 12|Differences between introverts and extroverts
dec-2019 3|Case study method: meaning, purpose and types
dec-2019 4|Behavioural assessment: types, advantages and disadvantages
dec-2019 8|The NEO Personality Inventory (NEO-PI)
dec-2019 10|Short note on the MMPI
dec-2019 11|Short note on self-actualisation
jun-2020 4|Assessment purpose; test norms, reliability and validity
jun-2020 10|The person-situation controversy
jun-2020 11|Short note on the MMPI-2
dec-2020 1|Classifying and discussing projective techniques
dec-2020 2|Critical evaluation of Carl Rogers' theory
dec-2020 3|Behavioural assessment: characteristics, assumptions and use
dec-2020 4|Types of self-report inventories; two described
dec-2020 10|Nomothetic versus idiographic approach
dec-2020 11|Short note on infant shyness
dec-2020 12|Short note on operant behaviour
dec-2021 1|Defining personality; Eysenck's type/trait hierarchy
dec-2021 10|Extinction and spontaneous recovery
dec-2022 1|Guilford's trait theory of personality
dec-2022 4|Assessment meaning and purpose; scientific criteria
dec-2022 10|Short note on generalisation and discrimination
dec-2022 11|Common versus unique traits
dec-2022 12|Short note on Children Apperception Test
jun-2023 10|Short note on personality inventories
jun-2023 11|Short note on the Five Factor model
jun-2023 12|Constitutional versus environmental traits
dec-2023 1|Defining personality; role of biological factors
dec-2023 3|Self-system in Bandura's social learning theory
dec-2023 5|Concept of Eysenck's hierarchical taxonomy
dec-2023 6|Self-report tests: strengths, weaknesses and remedies
dec-2023 7|Case study method: purpose and types
dec-2023 8|Nomothetic versus idiographic; theoretical model issues
dec-2023 9|Generalisation and discrimination in classical conditioning
dec-2023 11|Short note on defense mechanism
dec-2023 12|Short note on developmental epochs
jun-2024 1|Defining personality; the Big Five model
jun-2024 7|Ink-blot techniques of personality assessment
jun-2024 10|Short note on the MMPI-2
jun-2024 11|The self: real and ideal
jun-2025 8|Faking in inventories and how to avoid it
jun-2025 11|Differences between introverts and extroverts
dec-2025 9|Situational tests in behavioural assessment; limitations
dec-2025 11|Short note on Myers Briggs Type Indicator
dec-2025 12|NEO Personality Inventory (NEO-PI)
jun-2026 3|The various inkblot tests
jun-2026 6|Bandura's self-efficacy: role and sources
jun-2026 7|Faking in inventories; overcoming self-report weaknesses
jun-2026 9|Allport's characteristics of the mature personality
jun-2026 12|NEO Personality Inventory (NEO-PI)
''',
'MPCE-031': '''
jun-2012 4|Psychological contract; types of organisation by activity
jun-2012 6|Short notes: work motivation; extrinsic versus intrinsic motivation
jun-2012 7|Commitment components; commitment versus job satisfaction
jun-2012 8|Characteristics of a good leader
jun-2012 9|Short notes: team building; conflict resolution techniques; change management principles
jun-2012 10|Five basic principles of managing change
dec-2012 4|Organisation as a social system; types of organisation
dec-2012 6|Short notes: primary and secondary motives; reinforcement theory; equity theory
dec-2012 9|Short notes: change management issues; types of conflict
jun-2013 4|Short notes: extrinsic versus intrinsic motivation; McClelland's theory
jun-2013 8|Conflict: definition, sources, causes and types
jun-2013 10|Short notes: flexible working hours; quality control circles; OBM ethics
jun-2014 1|Organisation as machines, brains, cultures and political systems
jun-2014 3|Evaluating Maslow's hierarchy and Alderfer's ERG theory
jun-2014 4|Short notes: comparing OB models; schedules of reinforcement
jun-2014 6|Nature of management and managerial functions
jun-2014 8|Short notes: OB ethics; employee ownership; 12 C's of team building
dec-2014 2|Organisation as a social system; types of OB models
dec-2014 4|Short notes: extrinsic and intrinsic motivation; commitment components
dec-2014 8|Short notes: psychological contract; cognition in social learning; OB modification steps
jun-2015 10|Organisational behaviour in the Indian context
dec-2015 5|Defining OB; its cross-cultural approach
dec-2015 8|Flexible working hours, morale and productivity
dec-2015 12|Short note on team management
jun-2016 3|Work motivation: nature, process, characteristics and performance
jun-2016 9|Defining TQM; employee ownership
dec-2016 7|Kotter's eight steps to successful change
dec-2016 11|Short note on cognitive mapping
dec-2016 12|Short note on flexible working hours
jun-2017 3|Need hierarchy theory compared with two-factor theory
jun-2017 8|Thomas and Kilmann conflict styles; resolution steps
jun-2017 10|Short note on types of organisations
jun-2017 11|Short note on goal-setting theory
dec-2017 9|Classifying work motives; general model of motivation
jun-2018 11|Short note on extrinsic motivation
jun-2018 12|Short note on extinction
dec-2018 2|Organisation through Morgan's eight metaphors
dec-2018 12|Short note on the Porter-Lawler model
jun-2019 9|Any two kinds of work schedules
jun-2019 10|Short note on organisational culture
jun-2019 11|Short note on transformational leadership
jun-2019 12|Short note on organisational commitment
dec-2019 2|Differences in perceptions as an OB concept
dec-2019 12|Relationship between stress and conflict resolution
jun-2020 6|Change management and factors in consent to change
dec-2021 3|Motivation process for morale and productivity
dec-2021 7|Ten steps in conflict resolution
dec-2021 12|Short note on psychological contract
jun-2022 1|Defining OB; scope of organisational psychology
jun-2022 3|Leadership classification and characteristics
jun-2022 4|The social learning theory
jun-2022 5|Goals of organisational behaviour
jun-2022 6|Comparing models of organisational behaviour
jun-2022 7|The job characteristic model
jun-2022 8|Psychological contract and people-organisation relationship
jun-2022 9|Meta-needs and characteristics of self-actualised people
jun-2023 10|Short note on employee ownership
jun-2024 1|The various organisational metaphors
dec-2025 10|Managerial implications of reinforcement theory
jun-2026 2|Five conflict-handling styles; ten resolution steps
jun-2026 4|Luthans' five-step OBM plan and its applications
jun-2026 10|Short note on psychological contract
''',
'MPCE-032': '''
jun-2012 1|HR planning levels; HR and business strategy
jun-2012 2|Effective ways of managing people
jun-2012 3|Factors to consider when recruiting employees
jun-2012 4|Short-term programmes of HR planning
jun-2012 5|Short notes: locus of control and self-efficacy; Big Five; time management
jun-2012 6|Training and development: needs and implications
jun-2012 8|Short notes: Indian Patent Act; workplace discrimination; appraisal methods
dec-2012 1|Internal and external workforce; workforce paradoxes
dec-2012 3|Workplace behaviour types; overcoming dysfunctional behaviour
dec-2012 5|Short notes: developing HRM; HR benchmarking; anger management
dec-2012 7|Globalisation dilemmas faced by the HR head
dec-2012 8|Short notes: Indian labour laws; workplace bullying; preventing rights violations
jun-2013 1|Strategic business and workforce plans in HR planning
jun-2013 2|Strategic HRM and its theoretical models
jun-2013 3|Workplace behaviour types; overcoming dysfunctional behaviour
jun-2013 4|Short notes: self-esteem and self-efficacy; perception in organisations
jun-2013 5|Essential roles and functions of an HR manager
jun-2013 6|Cognitive methods of employee training
jun-2013 7|Factors contributing to globalisation
jun-2013 9|Indian labour laws: distinctive feature and acts
jun-2013 10|Short notes: international and global HRM; IPR; human rights violation
jun-2014 2|Big Five and other influential personality traits
jun-2014 4|Short notes: time management; principles of management
jun-2014 6|Workforce diversity: dimensions and reasons for emergence
jun-2014 8|Short notes: types of IPR; Minimum Wages Act
jun-2014 9|Workplace discrimination; laws on violence and discrimination
dec-2014 1|Talent inventory and workforce forecasting
dec-2014 2|Transforming HR staff and structure; benchmarking
dec-2014 3|Short-term programmes enhancing employee competency
dec-2014 4|Short notes: Six Sigma in HR; HR planning limitations
dec-2014 5|Two techniques of training and development
dec-2014 6|Workforce diversity and approaches to managing it
dec-2014 7|Multicultural organisation: characteristics and stages
dec-2014 8|Short notes: industry categories; Workmen's Compensation Act
dec-2014 9|Workplace harassment and its consequences
dec-2014 10|HRD strategies; an effective corporate counsellor
jun-2015 5|Two theoretical perspectives of strategic HRM
jun-2015 6|Cross-cultural training explained
jun-2015 8|The Minimum Wages Act, 1948
jun-2015 9|Significance of business strategy for HR leaders
jun-2015 10|Short note on sub-contracting
jun-2015 11|Brech's four elements of management
jun-2015 12|Short note on right to equality
dec-2015 1|Defining HR planning; forecasting supply and demand
dec-2015 3|Types of workplace bullying and sexual harassment
dec-2015 5|Apprenticeship training explained
dec-2015 8|The Industrial Disputes Act, 1947
dec-2015 10|Short note on voice training
dec-2015 11|Short note on globalisation
dec-2015 12|Right to freedom; right to freedom of religion
jun-2016 3|Defining HRD and its strategies
jun-2016 7|Characteristics of multicultural organisations
jun-2016 8|Globalisation and HRM in a changing environment
jun-2016 10|Short note on talent inventory
jun-2016 12|Short note on workplace harassment
dec-2016 2|One technique and method of training
dec-2016 4|Diversity and apprenticeship training
dec-2016 5|Dysfunctional behaviours and ways to overcome them
dec-2016 8|Defining SHRM; two theoretical perspectives
dec-2016 10|Short note on corporate social responsibility
dec-2016 11|The Trade Union Act, 1926
jun-2017 1|Dilemmas faced by the HR head
jun-2017 6|Two behavioural methods of training
jun-2017 7|Fundamental human rights of Indian citizens
jun-2017 10|Short note on talent inventory
jun-2017 12|Core conventions of the ILO
dec-2017 1|Activities and principles of management
dec-2017 2|Value of diversity; approaches to managing it
dec-2017 4|Types and issues of intellectual property rights
dec-2017 6|International HRM trends; future HR role
dec-2017 7|Workplace bullying and its types
dec-2017 8|Human rights violation and prevention strategies
dec-2017 10|HR strategy and business strategy relationship
dec-2017 12|The Minimum Wages Act, 1948
jun-2018 1|Short-term programmes in HR planning
jun-2018 2|Individual and organisational approaches to diversity
jun-2018 3|Intellectual property rights: concept and types
jun-2018 4|Corporate social responsibility: significance and types
jun-2018 5|Creative individuals; enhancing creativity in organisations
jun-2018 6|The downsizing plan in detail
jun-2018 8|Trade Union Act and Workmen's Compensation Act
jun-2018 9|Six strategies for employee retention
jun-2018 10|Short note on workplace bullying
jun-2018 11|Short note on locus of control
jun-2018 12|Short note on programmed instruction
dec-2018 1|Strategies for time management
dec-2018 3|Human rights violation: strategies, laws and responses
dec-2018 4|Traditional and modern performance appraisal methods
dec-2018 5|Attitude structure and key work attitudes
dec-2018 6|Evaluating a training programme: methods
dec-2018 7|Three cognitive methods of training
dec-2018 9|Operational strategies in a business plan
dec-2018 10|Short note on self-efficacy
dec-2018 11|Short note on diversity training
dec-2018 12|Short note on counselling
jun-2019 4|Needs assessment basis; training and development methods
jun-2019 5|Corporate counselling: effective ways and relevance
jun-2019 9|Different ways of time management
dec-2019 3|Process, activities and principles of management
dec-2019 4|Cross-cultural training: concept, goals, phases, design
dec-2019 8|Multicultural organisation: meaning and creation stages
dec-2019 10|Short note on workplace harassment
jun-2020 4|Business strategy for leaders; aligning with HR
jun-2020 5|Assertiveness training and ways of voice training
jun-2020 8|Strategies, laws and responses against rights violations
jun-2020 12|Short note on global instruments
dec-2022 1|Fitting HR practices into business strategy
dec-2022 2|Diversity relevance; individual and organisational approaches
dec-2022 4|HRD strategies; planned investment as innovation
dec-2022 5|Six Sigma interventions in HR professions
dec-2022 9|The Universal Declaration of Human Rights (1948)
dec-2022 10|Methods of evaluating training outcomes
dec-2022 11|The Trade Union Act, 1926
dec-2022 12|Short note on competency mapping
jun-2023 1|HR planning concept; HR and business strategy
jun-2023 10|Short note on talent inventory
jun-2023 12|The Industrial Disputes Act, 1947
jun-2024 1|Defining HR planning; forecasting supply and demand
jun-2024 5|Perception in an organisation
jun-2024 10|Short note on competency mapping
jun-2024 11|The Trade Unions Act, 1926
dec-2025 4|Performance appraisal: process, benefits and constraints
dec-2025 12|Short note on trademarks
jun-2026 3|Effects of workplace violence and prevention steps
jun-2026 6|Dysfunctional behaviour and methods to overcome it
jun-2026 7|Major functions of an HR manager
jun-2026 11|The Trade Union Act, 1926
jun-2026 12|Short note on competency mapping
''',
'MPCE-033': '''
jun-2012 2|Participative management explained
jun-2012 6|Initial diagnosis within the stages of OD
dec-2012 6|Selection and design of interventions in OD
dec-2012 9|Interventions related to the total organisation
jun-2013 1|Organisational development and organisational change discussed critically
jun-2013 3|Participation as a strategy for motivation
jun-2013 6|Diagnosis measures and its most important purpose
jun-2013 10|Short notes: motivation; coaching and counselling; empowerment
jun-2014 1|Organisational development versus organisational change
jun-2014 2|OD process and its most significant component
jun-2014 3|Job design and two approaches to it
jun-2014 5|Teamwork and problems affecting it
jun-2014 7|Diagnosis and its phases
jun-2014 8|Two models of change analysed critically
jun-2014 10|Information-based versus design-based interventions
dec-2014 1|Values and organisational culture in OD
dec-2014 2|Characteristics of OD and the most significant
dec-2014 3|Action research and its theories
dec-2014 4|Participation and empowerment compared
dec-2014 5|Team concept; creating high-performing teams
dec-2014 8|Two programme evaluation models analysed critically
dec-2014 10|Coaching versus mentoring
jun-2015 3|Concept of change; preparation before implementation
jun-2015 5|Multinational orientation in OD worldwide
jun-2015 9|Burke and Litwin's model of change
jun-2015 10|First-order change in OD
jun-2015 11|Short note on mentoring
jun-2015 12|Short note on cultural analysis
dec-2015 2|Organisational learning core areas; parallel structures
dec-2015 4|Mentoring and techniques used by mentors
dec-2015 5|Description of global orientation
dec-2015 6|Programmes to promote participation
dec-2015 9|Kotter's eight-step model of change
dec-2015 10|Second-order change in OD
dec-2015 11|Short note on executive coaching
dec-2015 12|Short note on management by objectives
jun-2016 2|Parallel learning structures and their features
jun-2016 3|Diagnosis defined and its phases
jun-2016 4|Effective interventions; designing intervention strategy
jun-2016 5|Major theories of action research
jun-2016 7|Teamwork and problems affecting it
jun-2016 10|Short note on values
jun-2016 11|Short note on behaviour modelling
jun-2016 12|Second-order change in OD
dec-2016 3|Concept of change; preparation before implementing
dec-2016 7|Team definition and stages of development
dec-2016 8|Kotter's eight-step plan for change
dec-2016 10|Short note on parallel learning structures
dec-2016 11|Short note on programme evaluation
dec-2016 12|Short note on mentoring
jun-2017 1|Job design: engineering versus job characteristics approaches
jun-2017 2|Empowerment: benefits, determinants and techniques
jun-2017 3|Concept of change; preparations before implementing
jun-2017 5|First-order versus second-order change
jun-2017 6|Participative management and its benefits
jun-2017 8|Normative re-educative strategy and its sub-strategies
jun-2017 9|Programme evaluation; Kirkpatrick's evaluation model
jun-2017 10|Short note on multinational orientation
jun-2017 11|Short note on cultural analysis
jun-2017 12|Short note on behaviour modelling
dec-2017 1|First-order change; action research
dec-2017 2|Teamwork and problems affecting it
dec-2017 3|Lewin's change model; Weisbord's six-box model
dec-2017 6|Significance and strengths of process consultation
dec-2017 9|T-groups; characteristics of OD programmes
dec-2017 11|Return on investment (ROI) model
dec-2017 12|Short note on executive coaching
jun-2018 4|Five stages of team development; team activities
jun-2018 6|Learning organisation versus bureaucratic organisation
jun-2018 10|Short note on first-order change
dec-2018 2|Teamwork and problems affecting it
dec-2018 3|Resistance to change; preparation before implementing
dec-2018 4|OD interventions and their major families
dec-2018 5|Action research and its major theories
dec-2018 10|Short note on job design
dec-2018 11|Short note on organisational change
jun-2019 3|Kirkpatrick and Phillips ROI evaluation models
jun-2019 11|Short note on cultural analysis
jun-2019 12|Short note on new-hire mentorship
dec-2019 5|Action research in detail
dec-2019 7|Teamwork and problems affecting it
dec-2019 10|Characteristics of OD programmes
dec-2019 11|Short note on executive coaching
dec-2019 12|Human relations approach to job design
jun-2020 3|Diagnosis and organisational processes to diagnose
jun-2020 5|Process consultation model of team building
jun-2020 10|Short note on global orientation
dec-2020 5|Defining OD; Weisbord's six-step model
dec-2020 6|Two approaches to job design
dec-2020 10|Short note on organisational learning
dec-2020 11|Short note on resistance to change
dec-2022 5|Key areas of OD worldwide
dec-2022 7|Teamwork and problems affecting it
dec-2022 10|Sub-strategies of normative re-educative strategies
dec-2022 11|Marvin Weisbord's six-box model
jun-2023 10|Short note on OD practitioners
jun-2023 11|Short note on team building
jun-2024 1|First- and second-order change; survey feedback
jun-2024 9|Techniques used in mentoring
jun-2024 10|Short note on teamwork
jun-2024 12|Short note on cultural analysis
dec-2025 3|Resistance, change strategies and one change model
dec-2025 7|Action research and its major memories (wording as printed)
dec-2025 8|Measures to develop high-performing teams
dec-2025 12|Short note on mentoring
jun-2026 4|Motivation and strategies for motivating employees
jun-2026 10|Short note on organisational culture
jun-2026 12|Short note on behaviour modelling
''',
}


def key(pid):
    m, y = pid.split('-')
    return (int(y), MONTH[m])


def short(pid):
    m, y = pid.split('-')
    return f'{SHORT[m]} {y}'


def long_(pid):
    m, y = pid.split('-')
    return f'{LONG[m]} {y}'


def text_of(code, pid):
    m, y = pid.split('-')
    return (LANE / 'text' / f'{code}_{LONG[m].lower()}{y}.txt').read_text()


def normalise(label):
    s = label.replace('‑', '-').replace('’', "'").replace('‘', "'")
    s = re.sub(r'\s*&\s*', ' and ', s)
    s = re.sub(r'\bvs\.?(?=\s)', 'versus', s)
    s = re.sub(r'\s+', ' ', s).strip().rstrip('.')
    return s[:1].upper() + s[1:]


def words(label):
    return len(label.split())


def parse_labels(code):
    out = {}
    for line in LABELS.get(code, '').strip().splitlines():
        head, label = line.split('|')
        pid, n = head.split()
        out[(pid, int(n))] = label.strip()
    return out


def scheme(code, paper):
    """Return (instructions, questionMarks, format, signature) from the printed scheme in the text layer."""
    t = ' '.join(text_of(code, paper['id']).split())
    assert re.search(r'Time\s*:\s*2\s*hours', t, re.I), (code, paper['id'], 'time')
    assert re.search(r'Maximum\s+Marks\s*:\s*50\b', t, re.I), (code, paper['id'], 'marks')
    n = len(paper['questions'])
    if not re.search(r'section', t, re.I):
        note = re.search(r'Note\s*:?(.*?)\s1\s*\.', t).group(1)
        note = re.sub(r'\((?:i|ii|iii)\)\s*', '', note).replace(' he answered', ' be answered').strip()
        assert 'any five' in note.lower() and 'equal marks' in note.lower() and n == 10, (code, paper['id'], note)
        return note, [10] * n, 'Any 5 of 10', ('old', note)
    assert n == 12, (code, paper['id'])
    counts = [m.lower() for m in re.findall(r'(?:Answer|Attempt)\s+any\s+(\w+)', t)]
    found = re.findall(r'in\s+(?:about\s+)?(\d{3})\s+words', t)
    wa, wb, wc = (found + [None])[:3]  # MPC-003 June 2023 prints no word limit for Section C
    assert counts[0] == 'two' and counts[1] in ('four', 'five') and wc in ('100', None), (code, paper['id'], counts, wa, wb, wc)
    assert re.search(r'(?:short|brief) notes\W+(?:on\W+)?any\W+two', t, re.I), (code, paper['id'])
    b = counts[1]
    second = (f'Second section: answer any four of five in about {wb} words each (4 × 6 = 24).' if b == 'four' else
              f'Second section: the paper prints “answer any five” for its five questions, in about {wb} words each (6 marks each).')
    compulsory = 'All sections are compulsory. ' if re.search(r'all\s+sections\s+are\s+compulsory', t, re.I) else ''
    instructions = (f'{compulsory}First section: answer any two of four questions in about {wa} words each (2 × 10 = 20). '
                    f'{second} Third section: short notes on any two of three '
                    + (f'in about {wc} words each (2 × 3 = 6).' if wc else '(2 × 3 = 6); no word limit is printed.'))
    return instructions, [10] * 4 + [6] * 5 + [3] * 3, None, ('new', (wa, wb, b, wc))


def build_papers(code, final, existing_all, report):
    fixes = parse_labels(code)
    used = set()
    existing = {p['id']: p for p in existing_all.get(code, [])}
    out = []
    for paper in sorted(final['papers'], key=lambda p: key(p['id']), reverse=True):
        pid = paper['id']
        instructions, marks, fmt, _ = scheme(code, paper)
        qs = paper['questions']
        assert [q['n'] for q in qs] == list(range(1, len(qs) + 1)), (code, pid)
        for q, mk in zip(qs, marks):
            if q['marks'] is not None and q['marks'] != mk:
                report.append(f'{code} {pid} Q{q["n"]}: extracted marks {q["marks"]} differ from printed scheme {mk}; scheme used')
        old = existing.get(pid, {})
        if (code, pid) in REVIEWED:
            assert old, (code, pid, 'expected a hand-reviewed entry')
            topics = [list(t) for t in old['topics']]
            assert [t[0] for t in topics] == [q['n'] for q in qs], (code, pid)
            for t in topics:
                if (code, pid, t[0]) in REMAP:
                    t[2] = REMAP[(code, pid, t[0])][0]
        else:
            topics = []
            for q in qs:
                label = fixes.get((pid, q['n']))
                if label:
                    used.add((pid, q['n']))
                else:
                    label = normalise(q['label'])
                unit = q['unit']
                if (code, pid, q['n']) in REMAP:
                    unit = REMAP[(code, pid, q['n'])][0]
                topics.append([q['n'], label, unit])
            for n, label, unit in topics:
                assert label and label.isascii(), (code, pid, n, label)
                if not (3 <= words(label) <= 9) and not label.startswith('Short notes:'):
                    raise AssertionError((code, pid, n, label, 'label length'))
        if old:
            assert old.get('sha256', paper['sha256']) == paper['sha256'], (code, pid, 'sha256')
            assert old.get('url', paper['url']) == paper['url'], (code, pid, 'url')
            assert old.get('pages', paper['pages']) == paper['pages'], (code, pid, 'pages')
        entry = {
            'id': pid,
            'session': paper['session'],
            'pages': paper['pages'],
            'duration': '2 hours',
            'maximumMarks': 50,
            'url': paper['url'],
            'verifiedAt': old.get('verifiedAt', paper['verifiedAt']),
            'sha256': paper['sha256'],
            'instructions': instructions,
            'questionMarks': marks,
            'topics': topics,
        }
        if fmt:
            entry['format'] = fmt
        if 'readingReviewedAt' in old:
            entry['readingReviewedAt'] = old['readingReviewedAt']
        out.append(entry)
    unused = set(fixes) - used
    assert not unused, (code, sorted(unused))
    for (c, pid, n) in IMPOSSIBLE:
        if c == code:
            assert any(p['id'] == pid for p in out), (c, pid)
    return out


def unit_titles(folder):
    out = {}
    for f in sorted((ROOT / folder / 'units').glob('block-*-unit-*.html')):
        b, u = re.findall(r'\d+', f.stem)
        h1 = re.search(r'<h1>(.*?)</h1>', f.read_text()).group(1)
        out[f'b{b}u{u}'] = (int(b), int(u), h1, f'units/{f.name}')
    return out


def heat(hits, n):
    share = hits / n
    if hits == 0:
        return 'none'
    if share >= .75:
        return 'very-high'
    if share >= .5:
        return 'high'
    if share >= .25:
        return 'medium'
    return 'low'


HEAT_LABEL = {'very-high': 'Very high', 'high': 'High', 'medium': 'Medium', 'low': 'Low', 'none': 'Not asked'}


def span(lo, hi):
    return str(lo) if lo == hi else f'{lo}–{hi}'


def ranges(n):
    vh, h, m = math.ceil(.75 * n), math.ceil(.5 * n), math.ceil(.25 * n)
    return {'very-high': span(vh, n), 'high': span(h, vh - 1), 'medium': span(m, h - 1), 'low': span(1, m - 1), 'none': '0'}


CSS = (ROOT / 'MPC 001 - Cognitive Psychology' / 'MPC001_PYQ_Analysis.html').read_text().split('<style>', 1)[1].split('</style>', 1)[0]
JS = (ROOT / 'MPC 001 - Cognitive Psychology' / 'MPC001_PYQ_Analysis.html').read_text().split('<script>', 1)[1].split('</script>', 1)[0]


# "Your revision" status block (study-progress.js), as on the MPC-004/005/006 PYQ pages: one revision
# status and note per unit row, keyed by syllabus order so re-sorting the table never changes a key.
# study-progress.js is deferred, so the init call is queued on window.mapcInit (see scripts/page-scripts.mjs).
def progress_scripts(course_key):
    return ('<script defer src="../supabase-client.js"></script>\n'
            '<script defer src="../app-auth.js"></script>\n'
            '<script defer src="../study-progress.js"></script>\n'
            '<script>(window.mapcInit = window.mapcInit || []).push(function () {\n'
            'var rows=[].slice.call(document.querySelectorAll("#unit-table tbody tr")).sort(function(a,b){return a.dataset.order-b.dataset.order;});\n'
            f'window.initStudyProgress?.({{course:"{course_key}",keys:rows.map(function(r){{return "pyq-unit-"+r.dataset.order;}}),targets:function(){{return rows.map(function(r){{return r.cells[0];}});}}}});\n'
            '});</script>\n')


def all_sessions(first, last):
    out = []
    y, m = first
    while (y, m) <= last:
        out.append(f'{"jun" if m == 6 else "dec"}-{y}')
        y, m = (y, 12) if m == 6 else (y + 1, 6)
    return out


def page(code, cfg, title, papers, missing):
    units = unit_titles(cfg['folder'])
    n = len(papers)
    chron = sorted(papers, key=lambda p: key(p['id']))
    total_q = sum(len(p['topics']) for p in papers)
    mapped_q = sum(1 for p in papers for t in p['topics'] if t[2])
    old = [p for p in chron if p.get('format')]
    new = [p for p in chron if not p.get('format')]
    R = ranges(n)
    sigs = {p['id']: scheme(code, {'id': p['id'], 'questions': p['topics']})[3] for p in papers}

    stats = {uid: dict(hits=0, q=0, m10=0, m6=0, m3=0, old=0, last=None, items=[]) for uid in units}
    unmapped = []
    for p in chron:
        seen = set()
        for (num, label, uid), mk in zip(p['topics'], p['questionMarks']):
            item = (p, num, mk, label)
            if not uid:
                unmapped.append(item)
                continue
            s = stats[uid]
            s['q'] += 1
            s['items'].append(item)
            if p.get('format'):
                s['old'] += 1
            else:
                s['m' + str(mk)] += 1
            s['last'] = p
            seen.add(uid)
        for uid in seen:
            stats[uid]['hits'] += 1

    runs = []
    for p in chron:
        s = sigs[p['id']]
        if runs and runs[-1][0] == s:
            runs[-1][1].append(p)
        else:
            runs.append([s, [p]])
    fmt_rows = []
    for (kind, detail), ps in runs:
        when = short(ps[0]['id']) if len(ps) == 1 else f"{short(ps[0]['id'])} – {short(ps[-1]['id'])}"
        count = f"{len(ps)} paper{'s' if len(ps) > 1 else ''}: " + ', '.join(short(p['id']) for p in ps)
        if kind == 'old':
            desc = f'Ten numbered questions, answer any five; all carry equal marks (10 each). Printed note: “{escape(detail)}”'
        else:
            wa, wb, b, wc = detail
            second = (f'any four of five 6-mark questions (about {wb} words)' if b == 'four' else
                      f'five 6-mark questions with the note printed as “answer any five” (about {wb} words)')
            third = f'(about {wc} words)' if wc else '(no word limit printed)'
            desc = (f'Three compulsory sections: any two of four 10-mark questions (about {wa} words), {second}, '
                    f'any two of three 3-mark short notes {third}.')
        fmt_rows.append(f'<tr><td>{when}</td><td>{desc}</td><td class="note">{count}</td></tr>')

    block_rows = []
    for b in sorted({u[0] for u in units.values()}):
        uids = [k for k, v in units.items() if v[0] == b]
        hits = sum(1 for p in papers if any(t[2] in uids for t in p['topics']))
        qs = sum(stats[u]['q'] for u in uids)
        best = max(stats[u]['hits'] for u in uids)
        tops = [u for u in uids if stats[u]['hits'] == best]
        if best == 0:
            top = '—'
        elif len(tops) == 1:
            top = f'Unit {units[tops[0]][1]}: {escape(units[tops[0]][2])} ({best} papers)'
        else:
            top = '; '.join(f'Unit {units[u][1]}: {escape(units[u][2])}' for u in tops) + f' ({best} papers each)'
        block_rows.append(f'<tr><td>Block {b}</td><td class="num">{hits} of {n}</td><td class="num">{qs}</td><td>{top}</td></tr>')

    def li(p, num, mk, label):
        return f'<li><a href="{escape(p["url"])}" target="_blank" rel="noopener">{short(p["id"])}</a> · Q{num} · {mk} marks · {escape(label)}</li>'

    unit_rows = []
    counts = {k: 0 for k in HEAT_LABEL}
    for order, (uid, (b, u, utitle, href)) in enumerate(sorted(units.items(), key=lambda kv: (kv[1][0], kv[1][1])), 1):
        s = stats[uid]
        h = heat(s['hits'], n)
        counts[h] += 1
        last = s['last']
        lastk = key(last['id'])[0] * 100 + key(last['id'])[1] if last else 0
        pct = round(100 * s['hits'] / n)
        evidence = (f'<details><summary>{s["q"]} question{"s" if s["q"] != 1 else ""}</summary><ul>{"".join(li(*it) for it in s["items"])}</ul></details>'
                    if s['items'] else '<span class="muted">None in this set</span>')
        unit_rows.append(
            f'<tr data-heat="{h}" data-hits="{s["hits"]}" data-questions="{s["q"]}" data-order="{order}" data-last="{lastk}">'
            f'<td><span class="unit-code">Block {b} · Unit {u}</span><a class="unit-title" href="{href}">{escape(utitle)}</a>{evidence}</td>'
            f'<td><span class="chip {h}">{HEAT_LABEL[h]}</span></td>'
            f'<td class="num">{s["hits"]} of {n}<span class="bar" aria-hidden="true"><i style="width:{pct}%"></i></span></td>'
            f'<td class="num">{s["m10"]}</td><td class="num">{s["m6"]}</td><td class="num">{s["m3"]}</td><td class="num">{s["old"]}</td>'
            f'<td>{short(last["id"]) if last else "—"}</td></tr>')

    filt = ''.join(f'<button type="button" data-filter="{k}" data-label="{HEAT_LABEL[k]}" aria-pressed="false">{HEAT_LABEL[k]} <span class="muted">{counts[k]}</span></button>'
                   for k in HEAT_LABEL if counts[k])
    legend = ''.join(f'<li><strong>{HEAT_LABEL[k]}</strong>: in {R[k]} of the {n} papers</li>' for k in HEAT_LABEL)
    unmapped_html = ''.join(li(*it) for it in unmapped)
    held = sum(1 for (c, pid, num) in IMPOSSIBLE if c == code)

    src_rows = ''.join(
        f'<tr><td>{escape(p["session"])}</td><td class="num">{p["pages"]}</td><td>{"Any 5 of 10" if p.get("format") else "3 sections"}</td>'
        f'<td class="num">{len(p["topics"])}</td><td class="num">{sum(1 for t in p["topics"] if t[2])}</td>'
        f'<td class="break"><a href="{escape(p["url"])}" target="_blank" rel="noopener">{escape(p["url"])}</a></td>'
        f'<td><code>{p["sha256"][:12]}</code></td></tr>' for p in papers)

    sessions = ', '.join(escape(p['session']) for p in chron)
    missing_sorted = sorted(missing, key=key)
    first_new = new[0] if new else None
    last_old = old[-1] if old else None
    switch = ''
    if last_old and first_new and key(first_new['id']) > key(last_old['id']):
        between = all_sessions(key(last_old['id']), key(first_new['id']))[1:-1]
        gap = [s for s in between if s in missing]
        switch = (f'The last “answer any five” paper here is {short(last_old["id"])} and the first three-section paper is {short(first_new["id"])}; '
                  + ('no copy between them is missing.' if not gap else f'{", ".join(long_(s) for s in gap)} between them could not be found, so the switch may be earlier.'))
    notes = [v for (c, pid), v in sorted(PAPER_NOTES.items(), key=lambda kv: key(kv[0][1])) if c == code]
    notes_html = ''.join(f'<li>{escape(v)}</li>' for v in notes)
    held_note = (f' {held} of them had a unit tag that the block text does not support (for example a topic taught in a different unit); '
                 'they are left unmapped here rather than guessed.' if held else '')
    extra = f' {cfg["extra"]}' if cfg.get('extra') else ''

    html = f'''<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>{code} PYQ Analysis</title>
<meta name="description" content="{code} {escape(title)}: topic counts, mark bands and exam format history from {n} official IGNOU term-end papers, with every question linked to its source PDF.">
<style>{CSS}</style>
</head>
<body>
<main id="main" class="pq">
<p class="eyebrow">{code} · {escape(title)}</p>
<h1>{code} past-paper analysis</h1>
<p class="lead">Unit-by-unit counts from {n} official IGNOU term-end question papers, {short(chron[0]['id'])} to {short(chron[-1]['id'])}. Several sessions are missing from this set (listed below), so this is not a complete run. These counts describe past papers; they do not predict the next exam, and every unit stays on the syllabus.</p>
<div class="stats">
<div class="stat"><b>{n}</b><span>official papers ({len(old)} older format, {len(new)} three-section)</span></div>
<div class="stat"><b>{total_q}</b><span>numbered questions read</span></div>
<div class="stat"><b>{mapped_q}</b><span>mapped to one unit ({total_q - mapped_q} left unmapped)</span></div>
<div class="stat"><b>{short(first_new['id']) if first_new else '—'}</b><span>first three-section paper in this set</span></div>
</div>

<h2 id="coverage">Which papers are included</h2>
<p><strong>Included ({n}):</strong> {sessions}.</p>
<p><strong>Official copy not found ({len(missing_sorted)}):</strong> {', '.join(long_(s) for s in missing_sorted)}. These were looked for at the IGNOU question-paper addresses and were not available, so they are not counted. December 2026 has not been held yet.</p>
<p class="note">Every paper was downloaded from the IGNOU website on 1 December 2026 and checked: it is a PDF, the course code and session printed on it match, and its SHA-256 checksum is recorded in the source list at the end of this page.</p>

<h2 id="format">Exam format history</h2>
<p class="note">Taken from the instructions printed on each paper. Every paper in this set gives 2 hours and 50 maximum marks. {switch}</p>
<div class="table-wrap"><table><thead><tr><th scope="col">Papers</th><th scope="col">Format printed on the paper</th><th scope="col">Sessions</th></tr></thead><tbody>{''.join(fmt_rows)}</tbody></table></div>

<h2 id="blocks">Blocks at a glance</h2>
<p class="note">A paper counts once for a block if any of its questions maps to a unit in that block.</p>
<div class="table-wrap"><table><thead><tr><th scope="col">Block</th><th scope="col" class="num">Papers</th><th scope="col" class="num">Questions</th><th scope="col">Most frequent unit</th></tr></thead><tbody>{''.join(block_rows)}</tbody></table></div>

<h2 id="units">Units: heat, hits and mark bands</h2>
<p class="note"><strong>Papers</strong> counts how many of the {n} papers have at least one question on the unit, including optional questions. <strong>10, 6, 3</strong> count questions in the three-section papers by the marks of the whole numbered question. <strong>Older</strong> counts questions in the “answer any five” papers, where every question carries 10 marks. A question is counted only for a unit it clearly matches; questions that span units or could not be matched are listed separately below.</p>
<p class="note">Heat is set by share of papers (75% or more, 50–74%, 25–49%, under 25%):</p>
<ul class="plain note">{legend}</ul>
<div class="toolbar">
<div class="filters" role="group" aria-label="Filter units by heat"><button type="button" data-filter="all" data-label="All" aria-pressed="true">All <span class="muted">{len(units)}</span></button>{filt}</div>
<div class="sort"><label for="unit-sort">Order</label><select id="unit-sort"><option value="syllabus">Syllabus order</option><option value="hits">Most papers first</option><option value="recent">Most recently asked</option></select></div>
</div>
<p class="note" id="unit-summary" aria-live="polite"></p>
<div class="table-wrap"><table id="unit-table"><caption>Unit counts across {n} papers</caption><thead><tr><th scope="col">Unit and questions</th><th scope="col">Heat</th><th scope="col" class="num">Papers</th><th scope="col" class="num">10</th><th scope="col" class="num">6</th><th scope="col" class="num">3</th><th scope="col" class="num">Older</th><th scope="col">Last asked</th></tr></thead><tbody>
{''.join(unit_rows)}
</tbody></table></div>

<h2 id="unmapped">Questions not mapped to one unit ({len(unmapped)})</h2>
<p class="note">Left out of the unit counts because the question spans more than one unit (often an older “short notes on any two” question) or no single unit is a clear match.{held_note} Read them in the original paper.</p>
<ul class="plain">{unmapped_html}</ul>

<h2 id="method">How questions were mapped</h2>
<ul class="plain">
<li>Each question's text was copied from the official paper and checked word for word against it. Units were proposed by two local language models reading each unit's section headings and objectives in the prescribed block; where they disagreed, and in spot checks, the unit was decided by review against the block text. Unit titles are the ones used on this site's unit pages.</li>
<li>One numbered question counts once, under one unit or none. Sub-parts are not counted separately, and optional choices are counted like any other question.</li>
<li>Marks are the marks of the whole numbered question as printed in each paper's scheme (10, 6 and 3 in the three-section papers; 10 each in the older papers).</li>
<li>Topic labels are short paraphrases. Always read the printed question for its exact wording, sub-parts and marks split.</li>
<li>No answers are given here; this page counts questions only.</li>
{notes_html}</ul>
<p>Paper-by-paper tables with the same mappings: <a href="../coursework.html?course={code}&amp;view=analysis">open the {code} paper viewer</a>. Back to the <a href="{cfg['dash']}">{code} study desk</a>.{extra}</p>

<h2 id="sources">Source papers</h2>
<div class="table-wrap"><table><thead><tr><th scope="col">Session</th><th scope="col" class="num">Pages</th><th scope="col">Format</th><th scope="col" class="num">Questions</th><th scope="col" class="num">Mapped</th><th scope="col">Official PDF</th><th scope="col">SHA-256 (first 12)</th></tr></thead><tbody>{src_rows}</tbody></table></div>
</main>
<script>{JS}</script>
{progress_scripts(cfg['key'])}</body>
</html>
'''
    (ROOT / cfg['folder'] / cfg['file']).write_text(pyq_layout.apply(html))
    return dict(papers=n, first=short(chron[0]['id']), last=short(chron[-1]['id']), questions=total_q, mapped=mapped_q,
                unmapped=len(unmapped), heat=counts)


def main():
    papers_path = ROOT / 'coursework/papers.json'
    papers_all = json.loads(papers_path.read_text())
    registry = json.loads((ROOT / 'data/programmes.json').read_text())
    titles = {c['code']: c['title'] for prog in registry['programmes'] for c in prog['courses']}
    only = set(sys.argv[1:])
    report = []
    for code, cfg in COURSES.items():
        if only and code not in only:
            continue
        final = json.loads((LANE / 'pyq2' / f'{code}_final.json').read_text())
        assert final['code'] == code
        papers_all[code] = build_papers(code, final, papers_all, report)
        info = page(code, cfg, titles[code], papers_all[code], final['missing'])
        print(code, info)
    for code, cfg in bapch.COURSES.items():
        if only and code not in only:
            continue
        final = json.loads((LANE / 'pyq2' / f'{code}_final.json').read_text())
        assert final['code'] == code
        papers_all[code] = bapch.build_papers(code, final, papers_all.get(code, []), sys.modules[__name__])
        info = bapch.page(code, cfg, papers_all[code], final, sys.modules[__name__])
        print(code, info)
    # Keep the key order stable: new course keys go after the existing ones they sort with
    # (MAPC core, MAPC electives, then BAPCH).
    order = sorted(papers_all, key=lambda c: (c.startswith('BPC'), not c.startswith('MPC-'), c))
    papers_all = {c: papers_all[c] for c in order}
    papers_path.write_text(json.dumps(papers_all, indent=2, ensure_ascii=False) + '\n')
    print('\n'.join(report))


if __name__ == '__main__':
    main()
