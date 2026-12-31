import { classifyBackSection, classifySection } from '@core/parsers/back-matter';
import { dedupeBack } from '@core/parsers/jats-front-back';

const text = (v) => ({ type: 'paragraph', inlines: [{ t: 'text', v }] });

test('讲代码的一节留着自己的标题；只讲数据的照旧归到文末', () => {
  for (const title of ['Code availability', '5. Data and code availability', 'Data and Code Availability Statement', 'Availability of data and code']) expect([title, classifySection(title, 'data-availability')]).toEqual([title, null]);
  for (const title of ['Data availability', 'Data Availability Statement', 'Availability of data and materials']) expect([title, classifySection(title)]).toEqual([title, 'dataAvailability']);
  expect(classifySection('Funding')).toBe('funding');
  expect(classifyBackSection('Code availability')).toBe('dataAvailability'); // 脚注和元数据没有自己的标题可留
});

test('PMC 在 Data Availability Statement 里又抄一遍的代码说明只留一份', () => {
  const ir = {
    sections: [{ title: [{ t: 'text', v: 'Methods' }], blocks: [], children: [{ title: [{ t: 'text', v: 'Code availability' }], blocks: [text('Code is on GitHub.')], children: [] }] }],
    back: { acknowledgements: [], dataAvailability: [text('Data are public.'), text('Code is on GitHub.')], funding: [], competingInterests: [], other: [] },
  };
  dedupeBack(ir);
  expect(ir.back.dataAvailability).toEqual([text('Data are public.')]);
});
