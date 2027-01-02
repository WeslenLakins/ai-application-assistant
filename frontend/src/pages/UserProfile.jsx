import React, { useEffect } from "react";
import { useDispatch, useSelector } from "react-redux";
import { string, object } from "yup";
import { useFormik } from "formik";
import { getUserProfile, updateUserProfile } from "../features/auth/authSlice";
import { toast } from "react-toastify";
import { useNavigate, Link } from "react-router-dom";
import BackButton from "../components/BackButton";

const passwordSchema = string().min(6);

const validationSchema = object({
	name: string().required(),
	email: string()
		.matches(
			/^(?!\d+@)\w+([-+.']\w+)*@(?!\d+\.)\w+([-.]\w+)*\.\w+([-.]\w+)*$/,
			"Invalid Email"
		)
		.required(),
	newPassword: passwordSchema.label("New Password"),
	currentPassword: passwordSchema
		.label("Current Password")
		.when("newPassword", ([newPassword], schema) => {
			if (newPassword) return schema.required();
			return schema;
		}),
});

const UserProfile = () => {
	const dispatch = useDispatch();
	const { user, isError, message } = useSelector((state) => state.auth);
	const navigate = useNavigate();

	useEffect(() => {
		if (isError) {
			toast.error(message);
		}
	}, [isError, message]);

	useEffect(() => {
		dispatch(getUserProfile("me"));
	}, [dispatch]);

	const formik = useFormik({
		enableReinitialize: true,
		initialValues: {
			_id: user ? user._id : "",
			name: user ? user.name : "",
			email: user ? user.email : "",
			newPassword: "",
			currentPassword: "",
		},
		validationSchema,
		onSubmit: (values) => {
			dispatch(updateUserProfile({ userData: values }));
		},
	});

	return (
		<div className='workspace-page'>
			<div className='site-container'>
				<BackButton url='/dashboard' label='Back to Dashboard' />

				<header className='workspace-header'>
					<div className='section-eyebrow'>Account</div>
					<h1 className='workspace-title'>Profile &amp; Billing</h1>
					<p className='workspace-subtitle'>
						Update your account information, change your password, or manage your
						subscription.
					</p>
				</header>

				<div className='profile-grid'>
					<section className='ui-card'>
						<h2 className='ui-card-title'>Account Details</h2>
						<p className='ui-card-desc'>
							Leave password fields blank if you only want to update your name
							or email.
						</p>

						<form className='ui-form' onSubmit={formik.handleSubmit}>
							<div className='ui-field'>
								<label className='ui-label' htmlFor='profile-name'>
									Name
								</label>
								<input
									id='profile-name'
									type='text'
									name='name'
									className='ui-input'
									value={formik.values.name}
									onChange={formik.handleChange}
									onBlur={formik.handleBlur}
								/>
								{formik.touched.name && formik.errors.name && (
									<div className='field-error'>{formik.errors.name}</div>
								)}
							</div>

							<div className='ui-field'>
								<label className='ui-label' htmlFor='profile-email'>
									Email
								</label>
								<input
									id='profile-email'
									type='email'
									name='email'
									className='ui-input'
									value={formik.values.email}
									onChange={formik.handleChange}
									onBlur={formik.handleBlur}
								/>
								{formik.touched.email && formik.errors.email && (
									<div className='field-error'>{formik.errors.email}</div>
								)}
							</div>

							<div className='ui-form-grid ui-form-grid-2'>
								<div className='ui-field'>
									<label className='ui-label' htmlFor='profile-current-pw'>
										Current Password
									</label>
									<input
										id='profile-current-pw'
										type='password'
										name='currentPassword'
										className='ui-input'
										placeholder='Enter current password'
										value={formik.values.currentPassword}
										onChange={formik.handleChange}
										onBlur={formik.handleBlur}
									/>
									{formik.touched.currentPassword &&
										formik.errors.currentPassword && (
											<div className='field-error'>
												{formik.errors.currentPassword}
											</div>
										)}
								</div>

								<div className='ui-field'>
									<label className='ui-label' htmlFor='profile-new-pw'>
										New Password
									</label>
									<input
										id='profile-new-pw'
										type='password'
										name='newPassword'
										className='ui-input'
										placeholder='Enter new password'
										value={formik.values.newPassword}
										onChange={formik.handleChange}
										onBlur={formik.handleBlur}
									/>
									{formik.touched.newPassword && formik.errors.newPassword && (
										<div className='field-error'>
											{formik.errors.newPassword}
										</div>
									)}
								</div>
							</div>

							<button
								className='ui-btn ui-btn-primary ui-btn-lg'
								type='submit'>
								Save Changes
							</button>
						</form>
					</section>

					<aside className='ui-card'>
						<h2 className='ui-card-title'>Subscription &amp; Billing</h2>
						<p className='ui-card-desc'>
							Manage your payment method in Stripe or review and cancel your
							plan.
						</p>
						<div className='pricing-card-actions'>
							<button
								type='button'
								className='ui-btn ui-btn-secondary ui-btn-full'
								onClick={() =>
									(window.location.href =
										"https://billing.stripe.com/p/login/dR6cPA9kG3c4dX2288")
								}>
								Stripe Billing Portal
							</button>
							<button
								type='button'
								className='ui-btn ui-btn-ghost ui-btn-full'
								onClick={() => navigate("/subscription")}>
								Manage or Cancel Plan
							</button>
							{user && user.isAdmin && (
								<Link
									to='/new-post'
									className='ui-btn ui-btn-primary ui-btn-full'>
									Create New Blog Post
								</Link>
							)}
						</div>
					</aside>
				</div>
			</div>
		</div>
	);
};

export default UserProfile;
