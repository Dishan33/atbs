"""Build original calculation exercises; recompute and assert their numeric answers."""
from pathlib import Path
from statistics import mean, variance, stdev
from math import sqrt, isclose
from html import escape as e
from itertools import combinations
import json
ROOT=Path(__file__).resolve().parents[1]
data=json.loads((ROOT/'coursework-data.js').read_text().split('window.COURSEWORK = ',1)[1].strip().removesuffix(';'))
course=next(c for c in data['courses'] if c['code']=='MPC-006')
refs={u['id']:u['source'] for u in course['units']}
# These are invented practice scores, not real participants or past-paper answers.
x=[2,4,4,6,9]; a=[2,4,6]; b=[5,7,9]; c=[8,10,12]
xs=[1,2,3,4];ys=[2,3,5,4]
sxy=sum((i-mean(xs))*(j-mean(ys)) for i,j in zip(xs,ys));sx=sum((i-mean(xs))**2 for i in xs);sy=sum((i-mean(ys))**2 for i in ys)
r=sxy/sqrt(sx*sy);slope=sxy/sx;intercept=mean(ys)-slope*mean(xs)
one=(mean(x)-3)/(stdev(x)/sqrt(len(x)))
d=[1,2,3,4,5];paired=mean(d)/(stdev(d)/sqrt(len(d)))
pooled=((len(a)-1)*variance(a)+(len(b)-1)*variance(b))/(len(a)+len(b)-2)
independent=(mean(a)-mean(b))/sqrt(pooled*(1/len(a)+1/len(b)))
groups=[a,b,c];grand=mean(a+b+c);between=sum(len(g)*(mean(g)-grand)**2 for g in groups);within=sum(sum((v-mean(g))**2 for v in g) for g in groups);f=(between/2)/(within/6)
chi=sum((o-20)**2/20 for o in [18,22,20])
expected={'mean':5,'variance':7,'r':.8,'slope':.8,'intercept':1.5,'one':1.6903085094570331,'paired':4.242640687119285,'independent':-1.8371173070873836,'between':54,'within':24,'f':6.75,'chi':.4}
actual=dict(mean=mean(x),variance=variance(x),r=r,slope=slope,intercept=intercept,one=one,paired=paired,independent=independent,between=between,within=within,f=f,chi=chi)
for key,value in expected.items():assert isclose(actual[key],value,rel_tol=1e-10,abs_tol=1e-10),(key,actual[key])
# Independent checks of the two probability claims used below.
f_tail=(6/(6+2*f))**3  # Closed-form survival function for F(2, 6).
assert round(f_tail,4)==0.0291
rank_allocations=list(combinations(range(1,7),3))
rank_u=[sum(ranks)-6 for ranks in rank_allocations]
assert sum(u in (0,9) for u in rank_u)/len(rank_u)==0.1
items=[
('Descriptive statistics','b1u2','For scores 2, 4, 4, 6, 9, find the mean, median, sample variance and sample standard deviation.',[
'Sum = 25; n = 5; mean = 25 / 5 = 5. The middle ordered score is 4, so the median is 4.',
'Deviations from 5 are −3, −1, −1, 1, 4. Their squares total 28.',
f'Sample variance s² = 28 / (5 − 1) = 7. Sample standard deviation s = √7 = {sqrt(7):.4f}.'],
'The average is 5 and the sample standard deviation is about 2.65 score units. If describing these five values as the whole population, divide by 5 instead: population variance = 5.6.', 'Do not mix the n and n − 1 denominators. Variance is in squared units; standard deviation is in the original units.'),
('Standard scores','b3u1','A score is 60 in a distribution with mean 50 and standard deviation 10. Find its z score.',[
'Use z = (score − mean) / standard deviation.',
'z = (60 − 50) / 10 = 1.'],
'The score is one standard deviation above the mean. A percentile needs a distributional model; z = 1 alone does not establish a percentile.', 'Standardising scores does not make a non-normal distribution normal.'),
('Pearson correlation','b2u1','For paired scores X = 1, 2, 3, 4 and Y = 2, 3, 5, 4, compute Pearson r.',[
'Mean X = 2.5; mean Y = 3.5. Sum of squared X deviations = 5; sum of squared Y deviations = 5.',
'Sum of cross-products of deviations = 4.',
'r = 4 / √(5 × 5) = 0.8; r² = 0.64.'],
'These four pairs show a positive linear association. In this fitted simple linear model, 64% of the observed Y variation is accounted for; this is not a claim of causation or population certainty.', 'Use paired observations in the same order. An outlier, restricted range or curved relationship can change the meaning of r.'),
('Regression prediction','b2u4','Use the same X and Y scores to fit Y on X and predict Y when X = 3.',[
'Slope b = sum of cross-products / sum of squared X deviations = 4 / 5 = 0.8.',
'Intercept a = mean Y − b × mean X = 3.5 − 0.8 × 2.5 = 1.5.',
'Predicted Y = 1.5 + 0.8X. At X = 3, predicted Y = 3.9; observed Y = 5; residual = 1.1.'],
'The line predicts 3.9 for this X value; an individual observation can differ from the prediction.', 'Predicting outside the observed X range requires justification. The regression of X on Y is a different fitted equation.'),
('One-sample t test','b3u2','Scores are 2, 4, 4, 6, 9. Test H₀: population mean = 3, using a two-sided 5% test.',[
'From the first exercise, mean = 5 and s² = 7. Standard error = √(7 / 5) = 1.1832.',
f't = (5 − 3) / 1.1832 = {one:.4f}; degrees of freedom = 5 − 1 = 4.',
'The two-sided 5% critical magnitude at 4 degrees of freedom is 2.776. The obtained magnitude is smaller.'],
'Fail to reject H₀ at 5%. This sample does not provide sufficient evidence that the population mean differs from 3.', 'For a small sample, a normal population model and independent observations matter. Failing to reject is not proving that the population mean equals 3.'),
('Paired t test','b3u2','Five people have after-minus-before differences of 1, 2, 3, 4, 5. Test a zero mean difference, two-sided at 5%.',[
'Mean difference = 3; squared deviations total 10; sample variance of differences = 10 / 4 = 2.5.',
'Standard error of the mean difference = √(2.5 / 5) = 0.7071.',
f't = 3 / 0.7071 = {paired:.4f}; degrees of freedom = 4. This exceeds the critical magnitude 2.776.'],
'Reject a zero population mean difference under the stated assumptions. The mean observed increase is 3 units.', 'Analyse the differences, not two unrelated groups. Differences should be independent across people and approximately normal for this small-sample test. A before–after change alone does not prove treatment causation.'),
('Independent-samples t test','b3u2','Separate groups have A = 2, 4, 6 and B = 5, 7, 9. Use the equal-variance t test, two-sided at 5%.',[
'Mean A = 4; mean B = 7. Both sample variances are 4, so pooled variance = 4.',
'Standard error of the difference = √[4 × (1/3 + 1/3)] = 1.6330.',
f't = (4 − 7) / 1.6330 = {independent:.4f}; degrees of freedom = 3 + 3 − 2 = 4. Its magnitude is below 2.776.'],
'Fail to reject equality of population means at 5%, despite the observed 3-unit difference.', 'This pooled calculation assumes equal population variances, independent observations and appropriate normal models. Unequal variances call for a different calculation, such as Welch’s t.'),
('One-way ANOVA','b3u3','Three independent groups are A = 2, 4, 6; B = 5, 7, 9; C = 8, 10, 12. Calculate the one-way ANOVA table.',[
'Group means = 4, 7, 10; grand mean = 7. Between-group sum of squares = 3(4 − 7)² + 3(7 − 7)² + 3(10 − 7)² = 54.',
'Each group has within-group sum of squares 8; total within-group sum of squares = 24. Total sum of squares = 78.',
'Between-group degrees of freedom = 2; within-group degrees of freedom = 6. Mean squares = 54/2 = 27 and 24/6 = 4.',
'F = 27 / 4 = 6.75. For F(2, 6), the upper-tail probability is approximately 0.0291.'],
'At α = .05, reject the hypothesis that all three population means are equal, assuming the model is suitable. Follow-up comparisons are needed to identify which means differ.', 'Check independent observations, equal population variances and approximately normal residuals. F is a ratio of mean squares, not raw sums of squares.'),
('Chi-square goodness of fit','b4u4','There are 60 independent categorical responses: 18, 22 and 20 in three categories. Test equal category probabilities at 5%.',[
'Under H₀, each category has expected frequency 60 / 3 = 20. No parameters were estimated from the observations.',
'χ² = (18 − 20)²/20 + (22 − 20)²/20 + (20 − 20)²/20 = 0.4.',
'Degrees of freedom = 3 − 1 = 2. The upper-tail 5% critical value is 5.991; 0.4 is smaller.'],
'Fail to reject equal category probabilities at 5%. This is a comparison of frequency patterns, not of arithmetic means.', 'Use counts rather than percentages; categories must be disjoint and observations independent. All expected frequencies here are 20.'),
('Mann–Whitney ranks','b4u2','For independent groups A = 1, 2, 3 and B = 4, 5, 6, calculate the two U values.',[
'The pooled observations have ranks 1 through 6, with no ties. Rank sum A = 6; rank sum B = 15.',
'U₁ = n₁n₂ + n₁(n₁ + 1)/2 − R₁ = 9 + 6 − 6 = 9. U₂ = 9 − U₁ = 0.',
'The smaller U is 0. There are 20 equally likely rank allocations under exchangeability; the two most extreme allocations give a two-sided exact p = 2/20 = 0.10.'],
'Even complete separation in this tiny sample is not significant at the two-sided 5% level. Use exact small-sample inference here.', 'Do not use a large-sample normal approximation uncritically. Ties require adjusted ranking, and interpreting this as a median test requires additional distributional assumptions.')]
assert len(items)==10
sections=[]
for i,(title,unit,prompt,steps,conclusion,caution) in enumerate(items,1):
 sections.append(f'<article class="unit" id="exercise-{i}"><p class="eyebrow">Exercise {i:02}</p><h2>{e(title)}</h2><p>{e(prompt)}</p><details><summary>Show the calculation and interpretation</summary><ol>'+''.join(f'<li>{e(step)}</li>' for step in steps)+f'</ol><p class="example"><strong>Interpretation.</strong> {e(conclusion)}</p><p class="caution"><strong>Check.</strong> {e(caution)}</p><a href="{refs[unit]}" target="_blank" rel="noopener">Related prescribed reading ↗</a></details></article>')
html='''<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>MPC-006 · Worked calculations</title><link rel="icon" href="favicon.svg"><link rel="stylesheet" href="coursework.css"></head><body><header class="workbook-header"><a href="MPC%20006%20-%20Statistics%20in%20Psychology/MPC006_Dashboard.html">← Statistics study desk</a><a href="coursework.html">Coursework map</a></header><main><p class="eyebrow">MPC-006 · Calculate, then interpret</p><h1>Work through the numbers.</h1><p class="intro">Ten original practice exercises with checked arithmetic. Try the question first, then reveal the steps. These are learning examples, not solutions copied from the past-paper archive.</p><p class="intro">State your design and assumptions before choosing a method. Round at the end, name the degrees of freedom, and write a conclusion about the variables.</p>'''+''.join(sections)+'''<footer><p>Calculation methods: <a href="https://itl.nist.gov/div898/software/dataplot/refman1/auxillar/t_test.htm">NIST t tests</a>, <a href="https://itl.nist.gov/div898/handbook/prc/section4/prc431.htm">NIST one-way ANOVA</a>, <a href="https://itl.nist.gov/div898/handbook/eda/section3/eda35f.htm">NIST goodness of fit</a>. Reference tables: <a href="https://www.itl.nist.gov/div898/handbook/mpc/section3/mpc3652.htm">t critical values</a>, <a href="https://www.itl.nist.gov/div898/handbook/eda/section3/eda3674.htm">chi-square critical values</a>.</p><p>Checked 15 October 2026. Worked examples do not replace a full audit of the inherited answer bank.</p></footer></main></body></html>'''
(ROOT/'statistics-worked.html').write_text(html)
print('PASS: 12 numeric answers, 2 probability checks and 10 exercise records verified.')
