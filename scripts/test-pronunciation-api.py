"""Run against a local LMS server started with LMS_MOCK_MODE=1. No production calls."""
import io
import json
import math
import time
import struct
import urllib.error
import urllib.request
import http.cookiejar
import wave

BASE = 'http://127.0.0.1:3110'

def client():
    return urllib.request.build_opener(urllib.request.HTTPCookieProcessor(http.cookiejar.CookieJar()))

def call(opener, path, data=None, method='GET', content_type=None):
    body = None if data is None else data if isinstance(data, bytes) else json.dumps(data).encode()
    headers = {'Content-Type': content_type or 'application/json'} if body is not None else {}
    request = urllib.request.Request(BASE + path, body, headers, method=method)
    try:
        with opener.open(request, timeout=45) as response:
            return response.status, json.load(response)
    except urllib.error.HTTPError as error:
        return error.code, json.load(error)

def recording():
    frequency = 220 + time.time_ns() % 97
    with io.BytesIO() as output:
        with wave.open(output, 'wb') as file:
            file.setnchannels(1)
            file.setsampwidth(2)
            file.setframerate(16000)
            file.writeframes(b''.join(struct.pack('<h', int(10000 * math.sin(2 * math.pi * frequency * i / 16000))) for i in range(32000)))
        return output.getvalue()

def multipart(fields, audio):
    boundary = 'testboundary'
    body = b''
    for name, value in fields.items():
        body += (f'--{boundary}\r\nContent-Disposition: form-data; name="{name}"\r\n\r\n{value}\r\n').encode()
    body += (f'--{boundary}\r\nContent-Disposition: form-data; name="audio"; filename="answer.wav"\r\nContent-Type: audio/wav\r\n\r\n').encode() + audio + (f'\r\n--{boundary}--\r\n').encode()
    return body, f'multipart/form-data; boundary={boundary}'

student, other_student, admin, stranger = client(), client(), client(), client()
assert call(stranger, '/api/pronunciation')[0] == 401
assert call(student, '/api/student-session', {'studentId': 'student-001', 'pin': '1234'}, 'POST')[0] == 200
status, data = call(student, '/api/pronunciation')
assert status == 200 and data['lesson']['id'] == 'gk003-time03-original-sample-v1'
assert len(data['lesson']['questions']) == 2
assert all('correctOptionId' not in item for item in data['lesson']['questions'])
audio = recording()
boundary = 'testboundary'
body = (f'--{boundary}\r\nContent-Disposition: form-data; name="audio"; filename="reading.wav"\r\nContent-Type: audio/wav\r\n\r\n').encode() + audio + (f'\r\n--{boundary}--\r\n').encode()
upload = lambda: call(student, '/api/pronunciation', body, 'POST', f'multipart/form-data; boundary={boundary}')
status, data = upload()
assert status == 200, data
assessment = data['assessment']
assert assessment['status'] == 'complete' and assessment['source'] == 'mock' and assessment['simple']['report_type'] == 'simple'
assert upload()[1]['assessment']['id'] == assessment['id']
answer_audio = recording()
answer_body, answer_type = multipart({'assessmentId': assessment['id'], 'questionId': 'weather', 'optionId': 'sunny'}, answer_audio)
answer_call = lambda opener: call(opener, '/api/pronunciation/answers', answer_body, 'POST', answer_type)
assert answer_call(stranger)[0] == 401
status, data = answer_call(student)
assert status == 200 and data['answer']['optionCorrect'] is True and data['answer']['recognition'] == 'mock' and data['answer']['transcript'] is None, data
assert answer_call(student)[1]['answer']['audioHash'] == data['answer']['audioHash']
assert call(student, '/api/pronunciation?id=' + assessment['id'])[1]['assessment']['answers']['weather']['status'] == 'complete'
second_body, second_type = multipart({'assessmentId': assessment['id'], 'questionId': 'bird', 'optionId': 'cat'}, recording())
status, data = call(student, '/api/pronunciation/answers', second_body, 'POST', second_type)
assert status == 200 and data['answer']['optionCorrect'] is False
assert call(stranger, '/api/pronunciation?id=' + assessment['id'])[0] == 401
assert call(other_student, '/api/student-session', {'studentId': 'student-002', 'pin': '5678'}, 'POST')[0] == 200
assert call(other_student, '/api/pronunciation?id=' + assessment['id'])[0] == 404
assert answer_call(other_student)[0] == 404
assert call(other_student, '/api/pronunciation')[1]['lesson'] is None
assert call(other_student, '/api/pronunciation', body, 'POST', f'multipart/form-data; boundary={boundary}')[0] == 403
assert call(admin, '/api/admin-session', {'pin': '9999'}, 'POST')[0] == 200
assert call(admin, '/api/pronunciation')[0] == 200
admin_assessment = call(admin, '/api/pronunciation?id=' + assessment['id'])[1]['assessment']
assert set(admin_assessment['answers']) == {'weather', 'bird'}
status, data = call(admin, '/api/pronunciation/report', {'assessmentId': assessment['id']}, 'POST')
assert status == 200 and data['report']['report_type'] == 'advanced', data
original_generated = data['report']['generated_at']
assert call(admin, '/api/pronunciation/report', {'assessmentId': assessment['id']}, 'POST')[1]['report']['generated_at'] == original_generated
assert call(student, '/api/pronunciation?id=' + assessment['id'])[1]['assessment']['advanced'] is None
status, data = call(admin, '/api/pronunciation/report', {'assessmentId': assessment['id'], 'publish': True, 'approve': True}, 'PATCH')
assert status == 200 and data['approvedAt']
assert call(student, '/api/pronunciation?id=' + assessment['id'])[1]['assessment']['advanced']['report_type'] == 'advanced'
print('PASS: passage reading, two choice+voice answers, transcript/mock provenance, answer deduplication, cross-student denial, teacher review, cached reports')
