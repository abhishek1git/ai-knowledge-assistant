// Generates the sample PDFs used by the seed script and tests.  Usage: npm run generate:pdfs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import PDFDocument from 'pdfkit';

const out = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../sample-data/pdfs');
fs.mkdirSync(out, { recursive: true });

// Each document is an array of pages; each page is { title, body[] }. Page numbers matter for citations.
const DOCS = {
  'northfield/Scholarship_Rules.pdf': [
    { title: 'Northfield University Scholarship Rules', body: [
      'Northfield University offers three scholarship programs: the Merit Scholarship, the Need-Based Grant and the Sports Scholarship.',
      'Scholarships are awarded per academic year and are applied directly to tuition charges.',
      'Applications for the Merit Scholarship and the Need-Based Grant are submitted online through the Student Portal.',
      'Sports Scholarships are awarded by the Athletics Department and are not applied for through the Student Portal.' ] },
    { title: 'Merit Scholarship: Eligibility', body: [
      'To be eligible for the Merit Scholarship a student must meet ALL of the following conditions:',
      '- The student must be in their second year of study or above (year 2 or higher).',
      '- The student must have a cumulative GPA of at least 3.5 on a 4.0 scale.',
      '- The student must be enrolled full-time, meaning at least 12 credits in the current semester.',
      'Students who already hold a Sports Scholarship may also receive the Merit Scholarship only if the Sports Scholarship covers less than 50% of tuition.',
      'A student whose Sports Scholarship covers 50% or more of tuition is not eligible for the Merit Scholarship.',
      'First-year students are not eligible for the Merit Scholarship regardless of their entrance exam results.' ] },
    { title: 'Merit Scholarship: Award Tiers', body: [
      'Eligible students receive one of three award tiers, determined by cumulative GPA:',
      '- Gold tier: GPA of 3.9 or higher receives 100% of tuition.',
      '- Silver tier: GPA of 3.7 up to 3.89 receives 60% of tuition.',
      '- Bronze tier: GPA of 3.5 up to 3.69 receives 30% of tuition.',
      'The total of all scholarships held by a student cannot exceed 100% of tuition.' ] },
    { title: 'Application Procedure and Renewal', body: [
      'How to apply for the Merit Scholarship:',
      '1. Log in to the Student Portal and open the Financial Aid section.',
      '2. Select "Merit Scholarship" and confirm your current GPA and credit load.',
      '3. Upload your latest official transcript as a PDF.',
      '4. Submit one faculty recommendation letter.',
      '5. Submit the application before the deadline of March 15.',
      'Late applications are not accepted. Decisions are announced by May 1.',
      'Renewal: recipients must maintain a cumulative GPA of at least 3.3 and stay enrolled full-time. A recipient below 3.3 is placed on probation for one semester before the award is withdrawn.' ] },
  ],
  'northfield/Admissions_Guide.pdf': [
    { title: 'Undergraduate Admissions Guide', body: [
      'Northfield University accepts applications through two rounds: Early Action closes on November 1 and Regular Decision closes on January 15.',
      'The application fee is $75. Applicants with demonstrated financial hardship may request a fee waiver from the Admissions Office.',
      'Admission decisions for Early Action are released on December 15 and for Regular Decision on March 20.' ] },
    { title: 'Required Documents', body: [
      'Every applicant must submit: an official high school transcript, two letters of recommendation, and a personal essay of up to 650 words.',
      'International applicants must also submit proof of English proficiency: a TOEFL iBT score of at least 90 or an IELTS score of at least 6.5.',
      'Standardized test scores (SAT or ACT) are optional.' ] },
    { title: 'Tuition and Fees', body: [
      'Undergraduate tuition is $18,500 per semester for full-time students (12 to 18 credits).',
      'Graduate tuition is $14,200 per semester for full-time students (9 or more credits).',
      'The student services fee is $450 per semester for both undergraduate and graduate students.',
      'Part-time undergraduate students pay $1,650 per credit.' ] },
  ],
  'northfield/Student_Handbook.pdf': [
    { title: 'Student Handbook: Attendance and Housing', body: [
      'Attendance: students may miss no more than 20% of scheduled classes in any course. Exceeding this limit may result in a failing grade for that course.',
      'Housing: all first-year undergraduate students are required to live in campus housing. Second-year students may apply to live off campus.',
      'Housing applications open on April 1. A deposit of $300 is required to hold a room and is refundable until June 30.' ] },
    { title: 'Grade Appeals', body: [
      'A student who disagrees with a final grade may file a grade appeal.',
      'Step 1: Discuss the grade with the instructor within 10 business days of the grade being posted.',
      'Step 2: If unresolved, submit a written appeal to the department chair within a further 10 business days.',
      'Step 3: The department chair issues a decision within 15 business days. The decision of the Dean is final.' ] },
    { title: 'Library and Campus Services', body: [
      'The main library is open Monday to Friday from 8:00 a.m. to 11:00 p.m. and on weekends from 10:00 a.m. to 6:00 p.m.',
      'During final examination weeks the library is open 24 hours a day.',
      'Students may borrow up to 15 books for 4 weeks. Late books incur a fine of $0.50 per day.' ] },
  ],

  'meridian/HR_Leave_Policy.pdf': [
    { title: 'Meridian Logistics: Leave Policy', body: [
      'This policy applies to all full-time employees of Meridian Logistics.',
      'Annual leave entitlement depends on length of service:',
      '- Less than 2 years of service: 15 days per year.',
      '- 2 to 5 years of service: 20 days per year.',
      '- More than 5 years of service: 25 days per year.',
      'Up to 5 unused annual leave days may be carried over into the next calendar year. Days above this limit expire on December 31.' ] },
    { title: 'Sick and Parental Leave', body: [
      'Sick leave: employees receive 10 paid sick days per year. A doctor\'s note is required for absences of 3 or more consecutive days.',
      'Parental leave: the primary caregiver receives 16 weeks of paid leave and the secondary caregiver receives 6 weeks of paid leave.',
      'To qualify for parental leave an employee must have completed at least 12 months of continuous service.',
      'Parental leave must be taken within 12 months of the birth or adoption.' ] },
    { title: 'How to Request Leave', body: [
      'Leave requests are submitted in the Workday system.',
      'Requests for more than 3 consecutive days must be submitted at least 14 days in advance.',
      'Requests for 3 days or fewer must be submitted at least 2 business days in advance.',
      'Your manager approves or declines within 3 business days. Unapproved leave is treated as unauthorized absence.' ] },
  ],
  'meridian/Expense_Policy.pdf': [
    { title: 'Travel and Expense Reimbursement Policy', body: [
      'Employees are reimbursed for reasonable business expenses. All claims must be submitted within 30 days of the expense.',
      'Receipts are required for every expense above $25.',
      'Meal allowance: $60 per day for domestic travel and $90 per day for international travel.' ] },
    { title: 'Flights and Approvals', body: [
      'Flights must be booked in economy class. Business class is allowed only for flights of 6 hours or longer and requires VP approval.',
      'Expense approval thresholds: claims under $500 are approved by the direct manager; claims from $500 to $5,000 require Director approval; claims above $5,000 require VP and Finance approval.',
      'Personal entertainment, alcohol and traffic fines are never reimbursable.' ] },
  ],
  'meridian/Remote_Work_Policy.pdf': [
    { title: 'Remote Work Policy', body: [
      'Employees become eligible for remote work after completing 6 months of service.',
      'To be eligible the employee must also have a performance rating of "Meets Expectations" or higher in the most recent review.',
      'Eligible employees may work remotely up to 3 days per week. Core collaboration hours are 10:00 a.m. to 3:00 p.m. local time.' ] },
    { title: 'Equipment and Location', body: [
      'Remote employees receive a one-time home-office equipment stipend of $400.',
      'Remote work is permitted only from countries where Meridian Logistics has a registered legal entity: the United States, Canada, the United Kingdom and Germany.',
      'Employees must have a secure internet connection and use the company VPN for all internal systems.' ] },
  ],
};

for (const [rel, pages] of Object.entries(DOCS)) {
  const file = path.join(out, rel);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const pdf = new PDFDocument({ margin: 60, size: 'A4', info: { Title: path.basename(rel) } });
  pdf.pipe(fs.createWriteStream(file));
  pages.forEach((p, i) => {
    if (i) pdf.addPage();
    pdf.font('Helvetica-Bold').fontSize(18).text(p.title).moveDown(1);
    pdf.font('Helvetica').fontSize(12);
    p.body.forEach((line) => pdf.text(line, { lineGap: 4 }).moveDown(0.5));
  });
  pdf.end();
  console.log('wrote', rel, `${pages.length} pages`);
}
