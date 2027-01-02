import { useState, useEffect } from "react";
import {
	FaBars,
	FaTimes,
	FaSignOutAlt,
	FaUserCircle,
	FaBriefcase,
} from "react-icons/fa";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useDispatch, useSelector } from "react-redux";
import { logout, reset } from "../features/auth/authSlice";
import { reset as subscriptionReset } from "../features/subscription/subscriptionSlice";
import { track } from "@vercel/analytics";

function Header() {
	const [menuOpen, setMenuOpen] = useState(false);
	const navigate = useNavigate();
	const location = useLocation();
	const dispatch = useDispatch();
	const { user } = useSelector((state) => state.auth);

	useEffect(() => {
		setMenuOpen(false);
	}, [location.pathname, location.hash]);

	const onLogout = () => {
		setMenuOpen(false);
		dispatch(logout());
		dispatch(reset());
		dispatch(subscriptionReset());
		navigate("/");
	};

	const trackLinkClick = (linkName) => {
		setMenuOpen(false);
		track("Header Link Clicked", { name: linkName });
	};

	const pricingPath = user ? "/subscription" : "/#pricing";
	const isActive = (path) => location.pathname === path;

	return (
		<header className='site-header'>
			<div className='site-container site-header-inner'>
				<Link
					to='/'
					className='site-brand'
					onClick={() => trackLinkClick("Home")}>
					<span className='site-brand-mark' aria-hidden='true'>
						<FaBriefcase size={16} />
					</span>
					<span className='site-brand-name'>AI Application Assistant</span>
				</Link>

				<nav className='site-nav-desktop' aria-label='Main navigation'>
					<Link
						to='/dashboard'
						className={`site-nav-link ${isActive("/dashboard") ? "is-active" : ""}`}
						onClick={() => trackLinkClick("Dashboard")}>
						Dashboard
					</Link>
					{user && (
						<Link
							to='/interviews'
							className={`site-nav-link ${
								isActive("/interviews") || isActive("/screening") ? "is-active" : ""
							}`}
							onClick={() => trackLinkClick("Interviews")}>
							Interviews
						</Link>
					)}
					<Link
						to={pricingPath}
						className={`site-nav-link ${isActive("/subscription") ? "is-active" : ""}`}
						onClick={() => trackLinkClick("Pricing")}>
						Pricing
					</Link>
					<Link
						to='/posts'
						className={`site-nav-link ${isActive("/posts") ? "is-active" : ""}`}
						onClick={() => trackLinkClick("Posts")}>
						Blog
					</Link>
				</nav>

				<div className='site-auth-desktop'>
					{user ? (
						<>
							<Link
								to='/profile'
								className='site-nav-link'
								onClick={() => trackLinkClick("Profile")}>
								<FaUserCircle aria-hidden='true' />
								<span>Profile</span>
							</Link>
							<button
								type='button'
								className='ui-btn ui-btn-secondary ui-btn-sm'
								onClick={onLogout}>
								<FaSignOutAlt aria-hidden='true' />
								<span>Sign Out</span>
							</button>
						</>
					) : (
						<>
							<Link
								to='/login'
								className='ui-btn ui-btn-ghost ui-btn-sm'
								onClick={() => trackLinkClick("Sign In")}>
								Sign In
							</Link>
							<Link
								to='/register'
								className='ui-btn ui-btn-primary ui-btn-sm'
								onClick={() => trackLinkClick("Sign Up")}>
								Get Started Free
							</Link>
						</>
					)}
				</div>

				<button
					type='button'
					className='site-mobile-toggle'
					aria-label={menuOpen ? "Close navigation menu" : "Open navigation menu"}
					aria-expanded={menuOpen}
					aria-controls='mobile-nav-drawer'
					onClick={() => setMenuOpen((prev) => !prev)}>
					{menuOpen ? <FaTimes /> : <FaBars />}
				</button>
			</div>

			{menuOpen && (
				<div id='mobile-nav-drawer' className='site-mobile-menu'>
					<nav className='site-mobile-nav' aria-label='Mobile navigation'>
						<Link
							to='/'
							className={`site-nav-link ${isActive("/") ? "is-active" : ""}`}
							onClick={() => trackLinkClick("Home")}>
							Home
						</Link>
						<Link
							to='/dashboard'
							className={`site-nav-link ${isActive("/dashboard") ? "is-active" : ""}`}
							onClick={() => trackLinkClick("Dashboard")}>
							Dashboard
						</Link>
						{user && (
							<>
								<Link
									to='/interviews'
									className={`site-nav-link ${isActive("/interviews") ? "is-active" : ""}`}
									onClick={() => trackLinkClick("Interviews")}>
									AI Interviews
								</Link>
								<Link
									to='/screening'
									className={`site-nav-link ${isActive("/screening") ? "is-active" : ""}`}
									onClick={() => trackLinkClick("Screening")}>
									Business Screening
								</Link>
							</>
						)}
						<Link
							to={pricingPath}
							className={`site-nav-link ${isActive("/subscription") ? "is-active" : ""}`}
							onClick={() => trackLinkClick("Pricing")}>
							Pricing
						</Link>
						<Link
							to='/posts'
							className={`site-nav-link ${isActive("/posts") ? "is-active" : ""}`}
							onClick={() => trackLinkClick("Posts")}>
							Blog
						</Link>
					</nav>

					<div className='site-mobile-actions'>
						{user ? (
							<>
								<Link
									to='/profile'
									className='ui-btn ui-btn-secondary ui-btn-full'
									onClick={() => trackLinkClick("Profile")}>
									<FaUserCircle aria-hidden='true' />
									<span>Profile</span>
								</Link>
								<button
									type='button'
									className='ui-btn ui-btn-primary ui-btn-full'
									onClick={onLogout}>
									<FaSignOutAlt aria-hidden='true' />
									<span>Sign Out</span>
								</button>
							</>
						) : (
							<>
								<Link
									to='/login'
									className='ui-btn ui-btn-secondary ui-btn-full'
									onClick={() => trackLinkClick("Sign In")}>
									Sign In
								</Link>
								<Link
									to='/register'
									className='ui-btn ui-btn-primary ui-btn-full'
									onClick={() => trackLinkClick("Sign Up")}>
									Get Started Free
								</Link>
							</>
						)}
					</div>
				</div>
			)}
		</header>
	);
}

export default Header;
