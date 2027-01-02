const asyncHandler = require('express-async-handler')
const { generateText } = require('../config/openai')
const { wrapController } = require('../middleware/documentErrorMiddleware')
const { buildCoverLetterPrompt, isValidTone } = require('../common/documentPrompts')
const { validateEditedText, requireValidId } = require('../common/documentEdits')

const User = require('../models/userModel')
const Job = require('../models/jobModel')


// @desc:     Get jobs
// @route:    GET /api/jobs
// @access:   Private
const getJobs = asyncHandler(async (req, res) => {
  // Get the user using the id in the token.
  const user = await User.findById(req.user._id)

  // If the user is not found, throw an error.
  if (!user) {
    res.status(401)
    throw new Error('User not found.')
  }

  // Get the jobs for the user.
  const jobs = await Job.find({ user: req.user._id })

  res.status(200).json(jobs)
})

// @desc:     Get job
// @route:    GET /api/job/:id
// @access:   Private
const getJob = asyncHandler(async (req, res) => {
  // Get the user using the id in the token.
  const user = await User.findById(req.user._id)

  // If the user is not found, throw an error.
  if (!user) {
    res.status(401)
    throw new Error('User not found.')
  }

  // Get the job for the user.
  const job = await Job.findById(req.params.id)

  // If the job is not found, throw an error.
  if (!job) {
    res.status(404)
    throw new Error('Job not found.')
  }

  // If the user is not the owner of the job, throw an error.
  if (job.user.toString() !== req.user.id) {
    res.status(401)
    throw new Error('User not authorized.')
  }

  // Return the job.
  res.status(200).json(job)
})

// @desc:     Create job
// @route:    POST /api/jobs
// @access:   Private
const createJob = asyncHandler(async (req, res) => {
  // Destructure the fields input by the user from the request body.
  const { jobTitle, company, location, jobDescription, resume } = req.body || {}

  // If any of the fields are missing, throw an error.
  if (!jobTitle || !company || !location || !jobDescription || !resume) {
    res.status(400)
    throw new Error('Please fill out all fields.')
  }

  // Get the user using the id in the token.
  const user = await User.findById(req.user._id)

  // If the user is not found, throw an error.
  if (!user) {
    res.status(401)
    throw new Error('User not found.')
  }

  // Optional tone. Omitted means the default professional tone.
  const { tone } = req.body
  if (tone !== undefined && tone !== '' && !isValidTone(tone)) {
    res.status(400)
    throw new Error('Please choose a valid tone.')
  }

  // Generate the prompt for the coverLetter to send to OpenAI.
  const prompt = buildCoverLetterPrompt({ jobTitle, company, location, jobDescription, resume, tone })

  // Generate the coverLetter using OpenAI.
  const coverLetter = await generateText(prompt)

  // Create a new job with the user's id, the job title, company, location, job description, resume, and cover letter.
  const job = await Job.create({
    user: req.user._id,
    jobTitle,
    company,
    location,
    jobDescription,
    resume,
    coverLetter,
  })

  // Return the created job.
  res.status(201).json(job)
})

// @desc:     Delete job
// @route:    DELETE /api/jobs/:id
// @access:   Private
const deleteJob = asyncHandler(async (req, res) => {
  // Get the user using the id in the token.
  const user = await User.findById(req.user._id)

  // If the user is not found, throw an error.
  if (!user) {
    res.status(401)
    throw new Error('User not found.')
  }

  // Get the jobs for the user.
  const job = await Job.findById(req.params.id)

  // If the job is not found, throw an error.
  if (!job) {
    res.status(404)
    throw new Error('Job not found.')
  }

  // If the user is not the owner of the job, throw an error.
  if (job.user.toString() !== req.user.id) {
    res.status(401)
    throw new Error('User not authorized.')
  }

  // Delete the job.
  await Job.findByIdAndDelete(req.params.id)

  // Return success.
  res.status(200).json({ success: true })
})

// @desc:     Update job
// @route:    PUT /api/jobs/:id
// @access:   Private
const updateJob = asyncHandler(async (req, res) => {
  // Get the user using the id in the token.
  const user = await User.findById(req.user._id)

  // If the user is not found, throw an error.
  if (!user) {
    res.status(401)
    throw new Error('User not found.')
  }

  requireValidId(req, res, 'Cover letter')

  // Get the jobs for the user.
  const job = await Job.findById(req.params.id)

  // If the job is not found, throw an error.
  if (!job) {
    res.status(404)
    throw new Error('Job not found.')
  }

  // If the user is not the owner of the job, throw an error.
  if (job.user.toString() !== req.user.id) {
    res.status(401)
    throw new Error('User not authorized.')
  }

  // Only the cover letter text can be edited. Other fields, including the owner, are ignored.
  const coverLetter = validateEditedText(req.body && req.body.coverLetter, res, 'cover letter')

  const updatedJob = await Job.findByIdAndUpdate(
    req.params.id,
    { coverLetter },
    { new: true, runValidators: true }
  )

  // Return the job.
  res.status(200).json(updatedJob)
})

module.exports = wrapController({
  getJobs,
  getJob,
  createJob,
  deleteJob,
  updateJob,
})
