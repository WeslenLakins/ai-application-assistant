import React, { useState, useEffect } from "react";
import { useSelector, useDispatch } from "react-redux";
import { useNavigate } from "react-router-dom";
import { toast } from "react-toastify";
import { FaPlus, FaTrash } from "react-icons/fa";
import {
	createScratchResume,
	reset,
} from "../features/scratchResumes/scratchResumeSlice";
import Spinner from "../components/Spinner";
import BackButton from "../components/BackButton";

const SKILL_OPTIONS = [
	"Communication",
	"Teamwork",
	"Problem Solving",
	"Leadership",
	"Work Ethic",
	"Adaptability",
	"Project Management",
	"Time Management",
	"Critical Thinking",
	"Creativity",
	"Analytical Skills",
	"Technical Proficiency",
	"Interpersonal Skills",
	"Customer Service",
	"Attention to Detail",
	"Organizational Skills",
	"Flexibility",
	"Emotional Intelligence",
	"Multitasking",
	"Negotiation",
	"Digital Literacy",
	"Financial Literacy",
	"Entrepreneurial Skills",
	"Marketing",
	"Sales",
	"Language Skills",
	"Coding",
	"Social Media Management",
	"SEO/SEM",
	"Data Analysis",
	"Graphic Design",
	"Networking",
	"Public Speaking",
	"Writing and Editing",
	"Research",
	"Teaching and Training",
	"Cybersecurity",
	"Environmental Awareness",
	"Legal Compliance",
	"Risk Management",
	"Strategic Planning",
	"User Experience (UX)",
	"Supply Chain Management",
	"Quality Control",
	"Health and Safety",
	"Machine Learning/AI",
	"Blockchain",
	"Cloud Computing",
	"Agile Methodologies",
	"Sustainability",
];

const emptySchool = () => ({
	name: "",
	location: "",
	startDate: "",
	endDate: "",
	degree: "",
});

const emptyWork = () => ({
	company: "",
	location: "",
	startDate: "",
	endDate: "",
	title: "",
});

function NewScratchResume() {
	const dispatch = useDispatch();
	const navigate = useNavigate();

	const { user } = useSelector((state) => state.auth);
	const { isLoading, isError, isSuccess, message, scratchResume: createdResume } = useSelector(
		(state) => state.scratchResume
	);

	const [jobInfo, setJobInfo] = useState({
		jobTitle: "",
		company: "",
		location: "",
		jobDescription: "",
	});

	const [personal, setPersonal] = useState({
		firstName: "",
		lastName: "",
		email: "",
		phone: "",
		linkedInUrl: "",
		githubUrl: "",
		address: "",
		city: "",
		state: "",
		zip: "",
	});

	const [schools, setSchools] = useState([emptySchool(), emptySchool(), emptySchool()]);
	const [visibleSchools, setVisibleSchools] = useState(1);

	const [works, setWorks] = useState([
		emptyWork(),
		emptyWork(),
		emptyWork(),
		emptyWork(),
		emptyWork(),
	]);
	const [visibleWorks, setVisibleWorks] = useState(1);
	const [checkedItems, setCheckedItems] = useState({});

	useEffect(() => {
		if (isError) {
			toast.error(message);
			dispatch(reset());
		}

		if (isSuccess) {
			toast.success("New scratch resume created successfully!");
			dispatch(reset());
			navigate(createdResume && createdResume._id ? "/scratch-resume/" + createdResume._id : "/scratch-resumes");
		}
	}, [isError, isSuccess, dispatch, message, navigate, createdResume]);

	const updateSchool = (idx, field, value) => {
		setSchools((prev) =>
			prev.map((s, i) => (i === idx ? { ...s, [field]: value } : s))
		);
	};

	const updateWork = (idx, field, value) => {
		setWorks((prev) =>
			prev.map((w, i) => (i === idx ? { ...w, [field]: value } : w))
		);
	};

	const toggleSkill = (workIdx, skill) => {
		const key = `work${workIdx + 1}-${skill}`;
		setCheckedItems((prev) => ({ ...prev, [key]: !prev[key] }));
	};

	const handleSubmit = (e) => {
		e.preventDefault();

		const skillsFor = (workNum) =>
			Object.entries(checkedItems)
				.filter(([k, v]) => v && k.includes(`work${workNum}`))
				.map(([k]) => k);

		const resumeData = {
			...personal,
			...jobInfo,
			school1: schools[0].name,
			school1Location: schools[0].location,
			school1StartDate: schools[0].startDate,
			school1EndDate: schools[0].endDate,
			school1Degree: schools[0].degree,
			school2: schools[1].name,
			school2Location: schools[1].location,
			school2StartDate: schools[1].startDate,
			school2EndDate: schools[1].endDate,
			school2Degree: schools[1].degree,
			school3: schools[2].name,
			school3Location: schools[2].location,
			school3StartDate: schools[2].startDate,
			school3EndDate: schools[2].endDate,
			school3Degree: schools[2].degree,
			work1Company: works[0].company,
			work1Location: works[0].location,
			work1StartDate: works[0].startDate,
			work1EndDate: works[0].endDate,
			work1Title: works[0].title,
			work1Skills: skillsFor(1),
			work2Company: works[1].company,
			work2Location: works[1].location,
			work2StartDate: works[1].startDate,
			work2EndDate: works[1].endDate,
			work2Title: works[1].title,
			work2Skills: skillsFor(2),
			work3Company: works[2].company,
			work3Location: works[2].location,
			work3StartDate: works[2].startDate,
			work3EndDate: works[2].endDate,
			work3Title: works[2].title,
			work3Skills: skillsFor(3),
			work4Company: works[3].company,
			work4Location: works[3].location,
			work4StartDate: works[3].startDate,
			work4EndDate: works[3].endDate,
			work4Title: works[3].title,
			work4Skills: skillsFor(4),
			work5Company: works[4].company,
			work5Location: works[4].location,
			work5StartDate: works[4].startDate,
			work5EndDate: works[4].endDate,
			work5Title: works[4].title,
			work5Skills: skillsFor(5),
		};

		dispatch(createScratchResume(resumeData, user.token));
	};

	if (isLoading) {
		return <Spinner />;
	}

	return (
		<div className='workspace-page'>
			<div className='site-container workspace-narrow'>
				<BackButton
					url='/scratch-resume-dashboard'
					label='Back to Resume Builder'
				/>

				<header className='workspace-header'>
					<h1 className='workspace-title'>Build a Resume from Scratch</h1>
					<p className='workspace-subtitle'>
						Complete the sections below to generate a structured resume tailored
						to your target role.
					</p>
				</header>

				<form className='ui-form' onSubmit={handleSubmit}>
					{/* Target Job */}
					<section className='ui-card'>
						<h2 className='ui-card-title'>1. Target Role</h2>
						<p className='ui-card-desc'>
							Tell us which position you are applying for so we can align your
							resume.
						</p>
						<div className='ui-form'>
							<div className='ui-form-grid ui-form-grid-2'>
								<div className='ui-field'>
									<label className='ui-label' htmlFor='jobTitle'>
										Job Title
									</label>
									<input
										type='text'
										id='jobTitle'
										className='ui-input'
										placeholder='e.g. Operations Manager'
										value={jobInfo.jobTitle}
										onChange={(e) =>
											setJobInfo({ ...jobInfo, jobTitle: e.target.value })
										}
										required
									/>
								</div>
								<div className='ui-field'>
									<label className='ui-label' htmlFor='company'>
										Company
									</label>
									<input
										type='text'
										id='company'
										className='ui-input'
										placeholder='e.g. Summit Logistics'
										value={jobInfo.company}
										onChange={(e) =>
											setJobInfo({ ...jobInfo, company: e.target.value })
										}
										required
									/>
								</div>
							</div>
							<div className='ui-field'>
								<label className='ui-label' htmlFor='location'>
									Job Location
								</label>
								<input
									type='text'
									id='location'
									className='ui-input'
									placeholder='e.g. Remote or Atlanta, GA'
									value={jobInfo.location}
									onChange={(e) =>
										setJobInfo({ ...jobInfo, location: e.target.value })
									}
								/>
							</div>
							<div className='ui-field'>
								<label className='ui-label' htmlFor='jobDescription'>
									Job Description
								</label>
								<textarea
									id='jobDescription'
									className='ui-textarea'
									rows={5}
									placeholder='Paste the job description here...'
									value={jobInfo.jobDescription}
									onChange={(e) =>
										setJobInfo({ ...jobInfo, jobDescription: e.target.value })
									}
									required
								/>
							</div>
						</div>
					</section>

					{/* Personal Details */}
					<section className='ui-card'>
						<h2 className='ui-card-title'>2. Contact Information</h2>
						<p className='ui-card-desc'>
							Details that appear at the top of your resume.
						</p>
						<div className='ui-form'>
							<div className='ui-form-grid ui-form-grid-2'>
								<div className='ui-field'>
									<label className='ui-label' htmlFor='firstName'>
										First Name
									</label>
									<input
										type='text'
										id='firstName'
										className='ui-input'
										value={personal.firstName}
										onChange={(e) =>
											setPersonal({ ...personal, firstName: e.target.value })
										}
										required
									/>
								</div>
								<div className='ui-field'>
									<label className='ui-label' htmlFor='lastName'>
										Last Name
									</label>
									<input
										type='text'
										id='lastName'
										className='ui-input'
										value={personal.lastName}
										onChange={(e) =>
											setPersonal({ ...personal, lastName: e.target.value })
										}
										required
									/>
								</div>
							</div>
							<div className='ui-form-grid ui-form-grid-2'>
								<div className='ui-field'>
									<label className='ui-label' htmlFor='email'>
										Email
									</label>
									<input
										type='email'
										id='email'
										className='ui-input'
										value={personal.email}
										onChange={(e) =>
											setPersonal({ ...personal, email: e.target.value })
										}
										required
									/>
								</div>
								<div className='ui-field'>
									<label className='ui-label' htmlFor='phone'>
										Phone
									</label>
									<input
										type='tel'
										id='phone'
										className='ui-input'
										value={personal.phone}
										onChange={(e) =>
											setPersonal({ ...personal, phone: e.target.value })
										}
									/>
								</div>
							</div>
							<div className='ui-form-grid ui-form-grid-2'>
								<div className='ui-field'>
									<label className='ui-label' htmlFor='linkedInUrl'>
										LinkedIn URL (optional)
									</label>
									<input
										type='text'
										id='linkedInUrl'
										className='ui-input'
										placeholder='https://linkedin.com/in/...'
										value={personal.linkedInUrl}
										onChange={(e) =>
											setPersonal({ ...personal, linkedInUrl: e.target.value })
										}
									/>
								</div>
								<div className='ui-field'>
									<label className='ui-label' htmlFor='githubUrl'>
										Portfolio or GitHub URL (optional)
									</label>
									<input
										type='text'
										id='githubUrl'
										className='ui-input'
										placeholder='https://github.com/...'
										value={personal.githubUrl}
										onChange={(e) =>
											setPersonal({ ...personal, githubUrl: e.target.value })
										}
									/>
								</div>
							</div>
							<div className='ui-field'>
								<label className='ui-label' htmlFor='address'>
									Street Address (optional)
								</label>
								<input
									type='text'
									id='address'
									className='ui-input'
									value={personal.address}
									onChange={(e) =>
										setPersonal({ ...personal, address: e.target.value })
									}
								/>
							</div>
							<div className='ui-form-grid ui-form-grid-3'>
								<div className='ui-field'>
									<label className='ui-label' htmlFor='city'>
										City
									</label>
									<input
										type='text'
										id='city'
										className='ui-input'
										value={personal.city}
										onChange={(e) =>
											setPersonal({ ...personal, city: e.target.value })
										}
									/>
								</div>
								<div className='ui-field'>
									<label className='ui-label' htmlFor='state'>
										State
									</label>
									<input
										type='text'
										id='state'
										className='ui-input'
										value={personal.state}
										onChange={(e) =>
											setPersonal({ ...personal, state: e.target.value })
										}
									/>
								</div>
								<div className='ui-field'>
									<label className='ui-label' htmlFor='zip'>
										ZIP Code
									</label>
									<input
										type='text'
										id='zip'
										className='ui-input'
										value={personal.zip}
										onChange={(e) =>
											setPersonal({ ...personal, zip: e.target.value })
										}
									/>
								</div>
							</div>
						</div>
					</section>

					{/* Education */}
					<section className='ui-card'>
						<h2 className='ui-card-title'>3. Education</h2>
						<p className='ui-card-desc'>
							Add up to 3 schools or training programs.
						</p>
						{schools.slice(0, visibleSchools).map((s, idx) => (
							<div key={idx} className='scratch-section-block'>
								<div className='scratch-section-head'>
									<h3>Education #{idx + 1}</h3>
									{idx > 0 && idx === visibleSchools - 1 && (
										<button
											type='button'
											className='ui-btn ui-btn-ghost ui-btn-sm'
											onClick={() => setVisibleSchools((v) => v - 1)}>
											<FaTrash aria-hidden='true' /> Remove
										</button>
									)}
								</div>
								<div className='ui-form-grid ui-form-grid-2'>
									<div className='ui-field'>
										<label className='ui-label' htmlFor={`school-${idx}-name`}>
											School Name
										</label>
										<input
											type='text'
											id={`school-${idx}-name`}
											className='ui-input'
											value={s.name}
											onChange={(e) => updateSchool(idx, "name", e.target.value)}
										/>
									</div>
									<div className='ui-field'>
										<label className='ui-label' htmlFor={`school-${idx}-degree`}>
											Degree / Program
										</label>
										<input
											type='text'
											id={`school-${idx}-degree`}
											className='ui-input'
											value={s.degree}
											onChange={(e) =>
												updateSchool(idx, "degree", e.target.value)
											}
										/>
									</div>
								</div>
								<div className='ui-form-grid ui-form-grid-3'>
									<div className='ui-field'>
										<label className='ui-label' htmlFor={`school-${idx}-loc`}>
											Location
										</label>
										<input
											type='text'
											id={`school-${idx}-loc`}
											className='ui-input'
											value={s.location}
											onChange={(e) =>
												updateSchool(idx, "location", e.target.value)
											}
										/>
									</div>
									<div className='ui-field'>
										<label className='ui-label' htmlFor={`school-${idx}-start`}>
											Start Date
										</label>
										<input
											type='text'
											id={`school-${idx}-start`}
											className='ui-input'
											placeholder='e.g. Aug 2019'
											value={s.startDate}
											onChange={(e) =>
												updateSchool(idx, "startDate", e.target.value)
											}
										/>
									</div>
									<div className='ui-field'>
										<label className='ui-label' htmlFor={`school-${idx}-end`}>
											End Date
										</label>
										<input
											type='text'
											id={`school-${idx}-end`}
											className='ui-input'
											placeholder='e.g. May 2023'
											value={s.endDate}
											onChange={(e) =>
												updateSchool(idx, "endDate", e.target.value)
											}
										/>
									</div>
								</div>
							</div>
						))}
						{visibleSchools < 3 && (
							<div style={{ marginTop: "var(--space-4)" }}>
								<button
									type='button'
									className='ui-btn ui-btn-secondary ui-btn-sm'
									onClick={() => setVisibleSchools((v) => Math.min(3, v + 1))}>
									<FaPlus aria-hidden='true' /> Add Another School
								</button>
							</div>
						)}
					</section>

					{/* Work Experience */}
					<section className='ui-card'>
						<h2 className='ui-card-title'>4. Work Experience</h2>
						<p className='ui-card-desc'>
							Add up to 5 past roles and select the skills you used in each.
						</p>
						{works.slice(0, visibleWorks).map((w, idx) => (
							<div key={idx} className='scratch-section-block'>
								<div className='scratch-section-head'>
									<h3>Experience #{idx + 1}</h3>
									{idx > 0 && idx === visibleWorks - 1 && (
										<button
											type='button'
											className='ui-btn ui-btn-ghost ui-btn-sm'
											onClick={() => setVisibleWorks((v) => v - 1)}>
											<FaTrash aria-hidden='true' /> Remove
										</button>
									)}
								</div>
								<div className='ui-form-grid ui-form-grid-2'>
									<div className='ui-field'>
										<label className='ui-label' htmlFor={`work-${idx}-title`}>
											Job Title
										</label>
										<input
											type='text'
											id={`work-${idx}-title`}
											className='ui-input'
											value={w.title}
											onChange={(e) => updateWork(idx, "title", e.target.value)}
										/>
									</div>
									<div className='ui-field'>
										<label className='ui-label' htmlFor={`work-${idx}-company`}>
											Company
										</label>
										<input
											type='text'
											id={`work-${idx}-company`}
											className='ui-input'
											value={w.company}
											onChange={(e) => updateWork(idx, "company", e.target.value)}
										/>
									</div>
								</div>
								<div className='ui-form-grid ui-form-grid-3'>
									<div className='ui-field'>
										<label className='ui-label' htmlFor={`work-${idx}-loc`}>
											Location
										</label>
										<input
											type='text'
											id={`work-${idx}-loc`}
											className='ui-input'
											value={w.location}
											onChange={(e) =>
												updateWork(idx, "location", e.target.value)
											}
										/>
									</div>
									<div className='ui-field'>
										<label className='ui-label' htmlFor={`work-${idx}-start`}>
											Start Date
										</label>
										<input
											type='text'
											id={`work-${idx}-start`}
											className='ui-input'
											placeholder='e.g. Jun 2021'
											value={w.startDate}
											onChange={(e) =>
												updateWork(idx, "startDate", e.target.value)
											}
										/>
									</div>
									<div className='ui-field'>
										<label className='ui-label' htmlFor={`work-${idx}-end`}>
											End Date
										</label>
										<input
											type='text'
											id={`work-${idx}-end`}
											className='ui-input'
											placeholder='e.g. Present'
											value={w.endDate}
											onChange={(e) => updateWork(idx, "endDate", e.target.value)}
										/>
									</div>
								</div>
								<div className='ui-field'>
									<span className='ui-label'>Relevant Skills</span>
									<div className='skill-chip-grid'>
										{SKILL_OPTIONS.map((skill) => {
											const key = `work${idx + 1}-${skill}`;
											const checked = Boolean(checkedItems[key]);
											return (
												<label
													key={key}
													className={`skill-chip ${checked ? "is-checked" : ""}`}>
													<input
														type='checkbox'
														name={key}
														checked={checked}
														onChange={() => toggleSkill(idx, skill)}
													/>
													<span>{skill}</span>
												</label>
											);
										})}
									</div>
								</div>
							</div>
						))}
						{visibleWorks < 5 && (
							<div style={{ marginTop: "var(--space-4)" }}>
								<button
									type='button'
									className='ui-btn ui-btn-secondary ui-btn-sm'
									onClick={() => setVisibleWorks((v) => Math.min(5, v + 1))}>
									<FaPlus aria-hidden='true' /> Add Another Role
								</button>
							</div>
						)}
					</section>

					<button
						type='submit'
						className='ui-btn ui-btn-primary ui-btn-lg ui-btn-full'>
						Generate Resume
					</button>
				</form>
			</div>
		</div>
	);
}

export default NewScratchResume;
