import React from 'react'
import { Alert, Autocomplete, Box, Button, MenuItem, Stack, TextField, Typography } from '@mui/material'
import { AttributeService, GameService } from '../../services'
import { inputSx } from '../../common/modalStyles'

const errorMessage = (err, fallback) => typeof err.response?.data === 'string' ? err.response.data : fallback

const GameAttributeSettings = ({ fields, onChange }) => {
  const [games, setGames] = React.useState([])
  const [game, setGame] = React.useState(null)
  const [fieldKey, setFieldKey] = React.useState('')
  const [configuration, setConfiguration] = React.useState([])
  const [choice, setChoice] = React.useState('')
  const [editing, setEditing] = React.useState(null)
  const [removing, setRemoving] = React.useState(null)
  const [loading, setLoading] = React.useState(false)
  const [saving, setSaving] = React.useState(false)
  const [error, setError] = React.useState('')
  const [refresh, setRefresh] = React.useState(0)
  const gameKey = game?.key

  React.useEffect(() => {
    GameService.getGames()
      .then(({ data }) => setGames(data))
      .catch(() => setError('Could not load games.'))
  }, [])

  React.useEffect(() => {
    if (gameKey == null) return
    let cancelled = false
    setLoading(true)
    AttributeService.getGameAttributes(gameKey, true)
      .then(({ data }) => { if (!cancelled) setConfiguration(data) })
      .catch(() => { if (!cancelled) setError('Could not load game attributes.') })
      .finally(() => { if (!cancelled) setLoading(false) })
    return () => { cancelled = true }
  }, [gameKey, fields, refresh])

  const field = configuration.find((item) => item.key === fieldKey)
  const save = async (action) => {
    setSaving(true)
    setError('')
    try {
      await action()
      setChoice('')
      setEditing(null)
      setRemoving(null)
      setRefresh((n) => n + 1)
      onChange()
    } catch (err) {
      setError(errorMessage(err, 'Could not save game attributes.'))
    } finally {
      setSaving(false)
    }
  }

  const clearChoice = () => {
    setEditing(null)
    setRemoving(null)
    setChoice('')
  }

  return (
    <Stack spacing={2} sx={{ mb: 3, p: 2, border: '1px solid #FFFFFF22', borderRadius: 2 }}>
      <Typography sx={{ color: 'white', fontWeight: 700 }}>Game attributes</Typography>
      <Autocomplete
        options={games}
        value={game}
        getOptionLabel={(item) => item.name}
        disabled={saving}
        onChange={(_, selected) => {
          setGame(selected)
          setFieldKey('')
          setConfiguration([])
          setError('')
          clearChoice()
        }}
        renderInput={(params) => <TextField {...params} label="Game" size="small" sx={inputSx} />}
      />
      {error && <Alert severity="error">{error}</Alert>}
      {game && loading && <Typography color="text.secondary">Loading attributes…</Typography>}
      {game && !loading && configuration.length === 0 && !error && (
        <Typography color="text.secondary">Create a field with Game as its parent to configure it here.</Typography>
      )}
      {game && !loading && configuration.length > 0 && (
        <TextField
          select label="Attribute" size="small" sx={inputSx} disabled={saving}
          value={field ? fieldKey : ''}
          onChange={(event) => { setFieldKey(event.target.value); clearChoice() }}
        >
          <MenuItem value="">Select an attribute</MenuItem>
          {configuration.map((item) => (
            <MenuItem key={item.key} value={item.key}>{item.label} ({item.available ? 'available' : 'unavailable'})</MenuItem>
          ))}
        </TextField>
      )}
      {game && field && !loading && (
        <>
          <Box>
            <Button disabled={saving} variant="outlined" onClick={() => save(() =>
              field.enabled
                ? AttributeService.disableGameAttribute(gameKey, field.key)
                : AttributeService.enableGameAttribute(gameKey, field.key)
            )}>
              {field.enabled ? 'Disable for this game' : 'Enable for this game'}
            </Button>
            {field.enabled && !field.available && (
              <Typography color="text.secondary" sx={{ mt: 1 }}>Enable its parent attribute to make it available.</Typography>
            )}
          </Box>
          {field.type === 'enum' && (
            <>
              <Box component="form" onSubmit={(event) => {
                event.preventDefault()
                if (!choice.trim() || saving || (!editing && !field.enabled)) return
                save(() => editing
                  ? AttributeService.updateOption(editing.id, { value: choice.trim() })
                  : AttributeService.addGameOption(gameKey, field.key, choice.trim()))
              }} sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
                <TextField label={editing ? 'Rename choice' : 'New choice'} size="small" sx={inputSx}
                  value={choice} onChange={(event) => setChoice(event.target.value)} disabled={saving || (!editing && !field.enabled)}
                  inputProps={{ maxLength: 128 }}
                />
                <Button type="submit" disabled={!choice.trim() || saving || (!editing && !field.enabled)}>
                  {editing ? 'Save name' : 'Add choice'}
                </Button>
                {editing && <Button onClick={clearChoice} disabled={saving}>Cancel</Button>}
              </Box>
              {field.options.map((option) => (
                <Stack key={option.id} direction="row" spacing={1} alignItems="center" flexWrap="wrap">
                  <Typography sx={{ color: 'white', flex: 1 }}>{option.value}</Typography>
                  {removing?.id === option.id ? (
                    <>
                      <Button color="error" disabled={saving} onClick={() =>
                        save(() => AttributeService.deleteOption(option.id))
                      }>Remove choice and its saved values</Button>
                      <Button disabled={saving} onClick={() => setRemoving(null)}>Cancel</Button>
                    </>
                  ) : (
                    <>
                      <Button disabled={saving} onClick={() => {
                        setEditing(option)
                        setChoice(option.value)
                        setRemoving(null)
                      }}>Rename</Button>
                      <Button color="error" disabled={saving} onClick={() => setRemoving(option)}>Remove</Button>
                    </>
                  )}
                </Stack>
              ))}
            </>
          )}
        </>
      )}
    </Stack>
  )
}

export default GameAttributeSettings
