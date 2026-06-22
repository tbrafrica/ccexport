# EMERGE Membership Application Form — QA & Comparison Report

**Prepared by:** Browser Automation QA Test  
**Date:** 29 May 2026  
**Scope:** Pre-migration testing of the EMERGE platform's member application form against the existing Fillout form  
**Status:** ✅ End-to-end test completed — Final submission page reached on both forms. Neither form was submitted.

---

## 1. Executive Summary

This report documents a field-by-field comparison of the current Fillout-based EMERGE Membership Application Form (`submit.theboardroomafrica.com/emergemembershipapplicationform`) against the new EMERGE platform application form (`app.emergeleaders.com/sign-up/member`).

The end-to-end flow on the EMERGE platform was successfully tested using dummy but realistic applicant data. All validation steps were passed. The test stopped at the final "COMPLETE SIGN UP" button as instructed — no form was submitted.

**Key Finding:** The EMERGE platform form is largely comprehensive and captures most of the data collected in the Fillout form. However, **CV/Resume Upload is absent from the EMERGE platform**, which is a critical gap. Several legacy Fillout fields are also missing, while the EMERGE platform introduces a significant number of new fields not present in Fillout.

---

## 2. Test Environment

| Item | Details |
|---|---|
| **Fillout Form URL** | `https://submit.theboardroomafrica.com/emergemembershipapplicationform` |
| **EMERGE Platform URL** | `https://app.emergeleaders.com/sign-up/member` |
| **Test Data Profile** | Amara Osei — Marketing Manager, Acme Financial Services Ltd, Accra, Ghana |
| **Test Outcome** | All sections completed; final page reached on both forms; no submission made |

---

## 3. Form Structure Comparison

### 3.1 Fillout Form — Page Structure

| # | Page Title |
|---|---|
| 1 | Welcome / Start |
| 2 | Personal Information & Privacy Statement |
| 3 | Personal and Contact Information |
| 4 | Professional Background |
| 5 | Previous Work Experience |
| 6 | Education Background |
| 7 | Leadership Experience |
| 8 | Career Aspirations and Development |
| 9 | Member Expectations |
| 10 | How did you hear about EMERGE? (Final Page) |

### 3.2 EMERGE Platform Form — Section Structure

| # | Section Title |
|---|---|
| 1 | Personal Information & Privacy Statement |
| 2 | Personal Details |
| 3 | Background |
| 4 | Biographic |
| 5 | Professional (Experience + Education) |
| 6 | Leadership |
| 7 | Career Aspirations and Development |
| 8 | Skills |
| 9 | Member Expectations |
| 10 | Programme Alignment (Final Page) |

---

## 4. Field-by-Field Comparison

### 4.1 Personal & Contact Information

| Field | Fillout | EMERGE Platform | Notes |
|---|---|---|---|
| First Name | ✅ | ✅ | |
| Last Name | ✅ | ✅ | |
| Date of Birth | ✅ | ✅ | |
| Gender | ✅ | ✅ | |
| Phone Number | ✅ | ✅ | |
| Email Address | ✅ | ✅ | |
| Nationality | ✅ | ✅ | |
| Country of Residence | ✅ | ✅ | |
| City | ✅ | ✅ | |
| LinkedIn URL | ✅ | ✅ | |
| English Proficiency | ✅ | ✅ | EMERGE allows multiple languages |
| Disability Status | ✅ | ❌ | **Missing from EMERGE platform** |
| Refugee Status | ✅ | ❌ | **Missing from EMERGE platform** |
| Video Bio URL | ❌ | ✅ | New in EMERGE platform |

### 4.2 Professional Background

| Field | Fillout | EMERGE Platform | Notes |
|---|---|---|---|
| Run/Own a Business | ✅ | ✅ | |
| Manage People | ✅ | ✅ | EMERGE places this in Leadership section |
| Job Title | ✅ | ✅ | |
| Organisation / Employer | ✅ | ✅ | |
| Employment Start Date | ✅ | ✅ | |
| Functional Area | ✅ | ✅ | |
| Industry | ✅ | ✅ | |
| Organisation/Industry Description | ✅ | ❌ | **Missing from EMERGE platform** |
| Employment Status | ✅ | ❌ | **Missing from EMERGE platform** |
| Organisation Type / Stage | ✅ | ❌ | **Missing from EMERGE platform** |
| Organisation Size | ✅ | ❌ | **Missing from EMERGE platform** |
| Total Years of Experience | ✅ | ❌ | **Missing from EMERGE platform** |
| Countries of Operation | ✅ | ✅ | |
| Have you been employed before? | ✅ | ❌ | **Missing from EMERGE platform** |
| CV / Resume Upload | ✅ | ❌ | ⚠️ **CRITICAL GAP — Missing from EMERGE platform** |
| Professional Summary / Bio | ❌ | ✅ | New in EMERGE platform |
| Preferred Job Location | ❌ | ✅ | New in EMERGE platform |
| Preferred Work Arrangement | ❌ | ✅ | New in EMERGE platform |
| Salary / Compensation | ❌ | ✅ | New in EMERGE platform |

### 4.3 Previous Work Experience

| Field | Fillout | EMERGE Platform | Notes |
|---|---|---|---|
| Previous Employer Name | ✅ | ✅ | |
| Previous Job Title | ✅ | ✅ | |
| Start Date | ✅ | ✅ | |
| End Date | ✅ | ✅ | |
| Add Multiple Entries | ✅ | ✅ | |

### 4.4 Education Background

| Field | Fillout | EMERGE Platform | Notes |
|---|---|---|---|
| Qualification / Degree Level | ✅ | ✅ | |
| Field of Study | ✅ | ✅ | |
| Institution Name | ✅ | ✅ | |
| Start Date | ✅ | ✅ | |
| End / Graduation Date | ✅ | ✅ | |

### 4.5 Leadership Experience

| Field | Fillout | EMERGE Platform | Notes |
|---|---|---|---|
| Career Stage | ✅ | ✅ | |
| Manages People | ✅ | ✅ | Moved to Leadership section in EMERGE |
| Number of Direct Reports | ✅ | ✅ | |
| Years Managing People | ✅ | ✅ | |
| Leadership Achievements | ❌ | ✅ | New in EMERGE platform |
| General Achievements | ❌ | ✅ | New in EMERGE platform |
| Voluntary / Other Experience | ❌ | ✅ | New in EMERGE platform |

### 4.6 Career Aspirations & Development

| Field | Fillout | EMERGE Platform | Notes |
|---|---|---|---|
| Leadership Challenge | ✅ | ✅ | |
| Actively Seeking New Role | ✅ | ✅ | |
| Future Career Vision | ✅ | ✅ | |
| Desired Outcomes (from programme) | ✅ | ✅ | |

### 4.7 Skills & Portfolio

| Field | Fillout | EMERGE Platform | Notes |
|---|---|---|---|
| Portfolio Links | ❌ | ✅ | New in EMERGE platform |
| Skills | ❌ | ✅ | New in EMERGE platform |

### 4.8 Member Expectations & Programme Alignment

| Field | Fillout | EMERGE Platform | Notes |
|---|---|---|---|
| Member Expectations Agreement | ✅ | ✅ | |
| How did you hear about EMERGE? | ✅ | ✅ | Moved to final page in EMERGE |
| Weekly Engagement Commitment | ❌ | ✅ | New in EMERGE platform |
| Schedule Considerations | ❌ | ✅ | New in EMERGE platform |
| Confirmation Checkboxes (×4) | ❌ | ✅ | New in EMERGE platform — explicit consent items |
| Current Career Stage (final) | ❌ | ✅ | New in EMERGE platform |

---

## 5. Gap Analysis Summary

### 5.1 Fields in Fillout NOT Captured in EMERGE Platform

| # | Field | Severity | Recommendation |
|---|---|---|---|
| 1 | **CV / Resume Upload** | 🔴 Critical | Must be added to EMERGE platform — essential for member screening |
| 2 | Employment Status | 🟡 Medium | Consider adding to Background or Professional section |
| 3 | Have you been employed before? | 🟡 Medium | Provides context for applicants without current employment |
| 4 | Organisation Type / Stage | 🟡 Medium | Useful for segmenting members by employer type |
| 5 | Organisation Size | 🟡 Medium | Useful for cohort matching |
| 6 | Total Years of Experience | 🟡 Medium | Key eligibility criterion — should be captured explicitly |
| 7 | Organisation Description | 🟢 Low | Partially replaced by Functional Area + Industry fields |
| 8 | Disability Status | 🟢 Low | Important for DEI monitoring — recommend adding |
| 9 | Refugee Status | 🟢 Low | Important for DEI monitoring — recommend adding |

### 5.2 Fields in EMERGE Platform NOT in Fillout (New Additions)

| # | Field | Notes |
|---|---|---|
| 1 | Video Bio URL | New — richer applicant profile |
| 2 | Professional Summary / Bio | New — narrative profile field |
| 3 | Preferred Job Location | New — career preference data |
| 4 | Preferred Work Arrangement | New — career preference data |
| 5 | Salary / Compensation | New — compensation data |
| 6 | Leadership Achievements | New — richer leadership profile |
| 7 | General Achievements | New — holistic profile |
| 8 | Voluntary / Other Experience | New — community engagement insight |
| 9 | Portfolio Links | New — supports diverse applicant types |
| 10 | Skills | New — enables skills-based matching |
| 11 | Weekly Engagement Commitment | New — programme alignment check |
| 12 | Schedule Considerations | New — programme alignment check |
| 13 | Confirmation Checkboxes (×4) | New — explicit consent and commitment confirmation |
| 14 | Current Career Stage (final page) | New — may overlap with Leadership section field |

---

## 6. End-to-End Test Results

### 6.1 EMERGE Platform — Test Data Used

| Field | Value Entered |
|---|---|
| First Name | Amara |
| Last Name | Osei |
| Email | amara.osei@example.com |
| Job Title | Marketing Manager |
| Nationality | Ghana |
| Country of Residence | Ghana |
| City | Accra |
| LinkedIn URL | https://linkedin.com/in/amara-osei |
| Language | English / Fluent |
| Date of Birth | *(pre-filled — not modified)* |
| Gender | *(pre-filled — not modified)* |
| Phone | *(pre-filled — not modified)* |
| Run a Business | No |
| Manages People | No |
| Functional Area | Marketing, Sales and Customer Relations |
| Area of Expertise | Financial Services |
| Countries of Operation | Ghana |
| Industry Experience | Finance |
| Professional Summary | Free-text marketing professional bio |
| Salary | 50,000 |
| Current Experience | Marketing Manager, Acme Financial Services Ltd (Jun 2025 – Present) |
| Education | Bachelor's Degree, Business Administration, University of Ghana |
| Leadership Achievements | *(optional — left blank)* |
| Leadership Challenge | Free-text response |
| Actively Seeking New Role | Yes, actively seeking |
| Future Career Vision | Free-text response |
| Desired Outcomes | 3 outcomes selected |
| Portfolio / Skills | *(optional — left blank)* |
| Member Expectations | Agreed |
| Programme Alignment fields | *(reached but not filled — no submission made)* |

### 6.2 Validation Test Results

| Section | Validation Passed? | Notes |
|---|---|---|
| Personal Details | ✅ | All required fields accepted |
| Background | ✅ | Multi-select dropdowns functioned correctly |
| Biographic | ✅ | Text and salary fields accepted |
| Professional | ✅ | Experience and education entries accepted |
| Leadership | ✅ | Section passed without optional entries |
| Career Aspirations | ✅ | All fields accepted |
| Skills | ✅ | Section passed without optional entries |
| Member Expectations | ✅ | Agreement selection accepted |
| Programme Alignment | ✅ (reached) | Final page reached — **not submitted** |

---

## 7. Issues Encountered During Testing

| # | Issue | Resolution |
|---|---|---|
| 1 | Nationality dropdown on Fillout pre-populated with "Algeria" | Removed by clicking the × tag |
| 2 | `form_input` failed on button-type comboboxes | Used direct `left_click` to open dropdown, then clicked desired option |
| 3 | Fillout form would not advance despite clicking "Next" | Gender dropdown remained open — clicked the option directly to confirm |
| 4 | Calendar date pickers closed unexpectedly | Clicked calendar icon directly, then clicked the date number |
| 5 | Fillout industries dropdown showed "No options" when typing | Cleared search, opened dropdown without typing, then clicked item |
| 6 | EMERGE Country of Residence required scrolling to find Ghana | Scrolled within dropdown list to locate and click "Ghana" |
| 7 | EMERGE language defaulted to "Swedish / Intermediate" | Opened dropdown, selected English, then changed proficiency to Fluent |
| 8 | EMERGE Professional date calendar navigation was complex | Used repeated back-arrow clicks to navigate to target month |

---

## 8. Recommendations

1. **🔴 Add CV/Resume Upload to the EMERGE platform form.** This is the most critical gap. Without it, the review team loses a key screening artifact. Recommend adding it to the Professional or Biographic section.

2. **🟡 Reinstate Employment Status and Organisation Type/Size fields.** These are useful for cohort segmentation and eligibility checks. Consider adding them to the Background or Professional section.

3. **🟡 Add a "Total Years of Experience" field.** This is referenced in eligibility criteria and should be explicitly captured rather than inferred from dates.

4. **🟡 Add "Have you been employed before?"** to support applicants who may be between jobs or in non-traditional employment.

5. **🟢 Consider adding Disability and Refugee Status fields** back in for DEI data capture, even as optional fields.

6. **🟢 Review the duplication of "Current Career Stage"** appearing both in the Leadership section and on the final Programme Alignment page. Confirm whether both are intentional.

7. **🟢 The four confirmation checkboxes on Programme Alignment** are a good addition for explicit commitment and consent. Ensure the wording aligns with what was communicated to applicants in previous cohorts.

---

## 9. Conclusion

The EMERGE platform application form is functionally sound and successfully guides applicants through the full registration workflow. All validation steps passed during testing. The platform introduces several valuable new fields that enrich applicant profiles (Professional Bio, Skills, Portfolio, Video Bio, Weekly Commitment, Achievements).

However, **the absence of CV/Resume upload is a critical gap that must be addressed before migrating away from the Fillout form.** Several other medium-priority fields should also be reviewed to ensure no data required for the member selection process is lost during the transition.

**Recommendation: Do not proceed with full migration until the CV/Resume upload field is added and the medium-priority gaps have been reviewed and addressed.**

---

*Report generated from browser-based end-to-end QA testing session on 29 May 2026.*