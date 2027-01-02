import { useEffect } from "react";
import { toast } from "react-toastify";
import { useSelector, useDispatch } from "react-redux";
import { useParams } from "react-router-dom";
import { FaCopy, FaDownload } from "react-icons/fa";
import { getResumeById, reset } from "../features/resumes/resumeSlice";
import Spinner from "../components/Spinner";
import BackButton from "../components/BackButton";
import jsPDF from "jspdf";
import html2canvas from "html2canvas";

function Resume() {
	const { id } = useParams();
	const dispatch = useDispatch();

	const { isLoading, isError, isSuccess, resume, message } = useSelector(
		(state) => state.resume
	);

	useEffect(() => {
		if (id) {
			dispatch(getResumeById(id));
		}
	}, [dispatch, id]);

	useEffect(() => {
		return () => {
			if (isSuccess) {
				dispatch(reset());
			}
		};
	}, [isSuccess, dispatch]);

	useEffect(() => {
		if (isError) {
			toast.error(message);
		}
	}, [isError, message]);

	if (isLoading) {
		return <Spinner />;
	}

	const handleDownloadPdf = async () => {
		const element = document.getElementById("resumeContent");
		if (!element) return;
		const clonedElement = element.cloneNode(true);
		clonedElement.classList.add("pdf-content");
		document.body.appendChild(clonedElement);

		const pdf = new jsPDF({
			orientation: "portrait",
			unit: "pt",
			format: "letter",
		});

		try {
			const canvas = await html2canvas(clonedElement, {
				scale: 1,
				scrollX: 0,
				scrollY: 0,
				useCORS: true,
			});
			const imgData = canvas.toDataURL("image/png");
			const imgProps = pdf.getImageProperties(imgData);
			const pdfWidth = pdf.internal.pageSize.getWidth();
			const pdfHeight = (imgProps.height * pdfWidth) / imgProps.width;

			pdf.addImage(imgData, "PNG", 0, 0, pdfWidth, pdfHeight);

			let remainingHeight = imgProps.height - pdf.internal.pageSize.getHeight();
			while (remainingHeight > 0) {
				pdf.addPage();
				pdf.addImage(
					imgData,
					"PNG",
					0,
					-pdfHeight + remainingHeight,
					pdfWidth,
					pdfHeight
				);
				remainingHeight -= pdf.internal.pageSize.getHeight();
			}
		} catch (error) {
			console.error("Error rendering canvas to PDF:", error);
		}

		pdf.save("resume.pdf");
		clonedElement.classList.remove("pdf-content");
		document.body.removeChild(clonedElement);
	};

	const handleCopyToClipboard = () => {
		const el = document.getElementById("resumeContent");
		const text = el ? el.innerText : "";
		navigator.clipboard
			.writeText(text)
			.then(() => toast.success("Resume copied to clipboard!"))
			.catch((err) => toast.error("Failed to copy resume: " + err));
	};

	return (
		<div className='workspace-page'>
			<div className='site-container workspace-narrow'>
				<BackButton url='/resumes' label='Back to Resumes' />

				<header className='workspace-header workspace-header-row'>
					<div>
						<h1 className='workspace-title'>
							{resume.jobTitle || "Revised Resume"}
						</h1>
						<p className='workspace-subtitle'>
							Created{" "}
							{resume.createdAt
								? new Date(resume.createdAt).toLocaleString("en-US")
								: ""}
						</p>
					</div>
					<div className='workspace-actions'>
						<button
							type='button'
							className='ui-btn ui-btn-secondary'
							onClick={handleCopyToClipboard}>
							<FaCopy aria-hidden='true' />
							<span>Copy Text</span>
						</button>
						<button
							type='button'
							className='ui-btn ui-btn-primary'
							onClick={handleDownloadPdf}>
							<FaDownload aria-hidden='true' />
							<span>Download PDF</span>
						</button>
					</div>
				</header>

				<div className='doc-meta-grid'>
					<div className='doc-meta-item'>
						<div className='doc-meta-label'>Job Title</div>
						<div className='doc-meta-value'>{resume.jobTitle || "—"}</div>
					</div>
					<div className='doc-meta-item'>
						<div className='doc-meta-label'>Company</div>
						<div className='doc-meta-value'>{resume.company || "—"}</div>
					</div>
					<div className='doc-meta-item'>
						<div className='doc-meta-label'>Location</div>
						<div className='doc-meta-value'>{resume.location || "—"}</div>
					</div>
				</div>

				<article id='resumeContent' className='doc-paper'>
					{resume.newResume &&
						resume.newResume
							.split("\n")
							.filter((line) => line.trim() !== "")
							.map((paragraph, index) => <p key={index}>{paragraph}</p>)}
				</article>
			</div>
		</div>
	);
}

export default Resume;
