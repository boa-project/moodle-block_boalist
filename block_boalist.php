<?php
// This file is part of Moodle - http://moodle.org/
//
// Moodle is free software: you can redistribute it and/or modify
// it under the terms of the GNU General Public License as published by
// the Free Software Foundation, either version 3 of the License, or
// (at your option) any later version.
//
// Moodle is distributed in the hope that it will be useful,
// but WITHOUT ANY WARRANTY; without even the implied warranty of
// MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
// GNU General Public License for more details.
//
// You should have received a copy of the GNU General Public License
// along with Moodle.  If not, see <http://www.gnu.org/licenses/>.


/**
 * Form for editing boalist block instances.
 *
 * @package   block_boalist
 * @copyright 2020 David Herney @ BambuCo
 * @license   http://www.gnu.org/copyleft/gpl.html GNU GPL v3 or later
 */

class block_boalist extends block_base {

    static $genericloaded = false;

    function init() {
        $this->title = get_string('pluginname', 'block_boalist');
    }

    function has_config() {
        return true;
    }

    function applicable_formats() {
        return array('all' => true);
    }

    function specialization() {
        if (isset($this->config->title)) {
            $this->title = $this->title = format_string($this->config->title, true, ['context' => $this->context]);
        } else {
            $this->title = get_string('newblocktitle', 'block_boalist');
        }
    }

    function instance_allow_multiple() {
        return true;
    }

    function get_content() {
        global $CFG, $OUTPUT;

        if ($this->content !== NULL) {
            return $this->content;
        }

        $this->content         =  new stdClass;
        $this->content->text   = '';
        $this->content->footer = '';

        if (empty($this->config->query)) {
            return $this->content;
        }

        $query = str_replace('{randomtoken}', '_' . time(), $this->config->query);
        $query = str_replace('{randomtokenday}', '_' . date('z'), $query);

        $size = !empty($this->config->size) ? (int)$this->config->size : 6;

        $curl = new curl();
        $json = $curl->get($query);

        if ($curl->get_errno()) {
            debugging('cURL error for BoA query: ' . $curl->error);
            return $this->content;
        }

        $info = $curl->get_info();
        if (!empty($info['http_code']) && ($info['http_code'] < 200 || $info['http_code'] >= 300)) {
            debugging('HTTP ' . $info['http_code'] . ' for BoA query: ' . $query);
            return $this->content;
        }

        if (!$json) {
            debugging('Empty response for BoA query: ' . $query);
            return $this->content;
        }

        $resources = json_decode($json);
        if (json_last_error() !== JSON_ERROR_NONE) {
            debugging('Invalid JSON for BoA query: ' . json_last_error_msg());
            return $this->content;
        }

        $html = '';
        if ($resources && is_array($resources)) {
            $i = 0;
            foreach ($resources as $resource) {
                if (!is_object($resource) || empty($resource->about)) {
                    continue;
                }

                $i++;
                if ($i > $size) {
                    break;
                }

                $title = '';
                if (!empty($resource->metadata) && !empty($resource->metadata->general) &&
                        !empty($resource->metadata->general->title) &&
                        isset($resource->metadata->general->title->none)) {
                    $title = $resource->metadata->general->title->none;
                }

                $views = 0;
                if (!empty($resource->social) && isset($resource->social->views)) {
                    $views = $resource->social->views;
                }

                $score = 0;
                if (!empty($resource->social) && is_object($resource->social->score) &&
                        property_exists($resource->social->score, 'avg') &&
                        !empty($resource->social->score->count)) {
                    $score = $resource->social->score->avg . '/' . $resource->social->score->count;
                }

                $html .= html_writer::start_tag('div', ['class' => 'one-resource', 'data-about' => $resource->about]);

                $html .= html_writer::start_tag('div', ['class' => 'customicon-box']);
                $html .= html_writer::empty_tag('img', ['src' => $this->choosepreview($resource), 'alt' => $title]);
                $html .= html_writer::end_tag('div');

                $html .= html_writer::start_tag('div', ['class' => 'panel-body']);
                $html .= html_writer::tag('label', $title);
                $html .= html_writer::end_tag('div');

                $html .= html_writer::start_tag('div', ['class' => 'panel-foot']);

                // Info into foot panel.
                if (!empty($resource->metadata) && property_exists($resource->metadata, 'technical') &&
                        is_object($resource->metadata->technical) &&
                        property_exists($resource->metadata->technical, 'format')) {
                    $html .= html_writer::start_tag('span', ['class' => 'social type']);
                    $html .= html_writer::tag('label', $resource->metadata->technical->format);
                    $html .= html_writer::end_tag('span');
                }

                $html .= html_writer::start_tag('span', ['class' => 'social views']);
                $html .= $OUTPUT->pix_icon('i/hide', get_string('views', 'block_boalist'));
                $html .= html_writer::tag('label', $views);
                $html .= html_writer::end_tag('span');

                $html .= html_writer::start_tag('span', ['class' => 'social score']);
                $html .= $OUTPUT->pix_icon('i/star', get_string('likes', 'block_boalist'));
                $html .= html_writer::tag('label', $score);
                $html .= html_writer::end_tag('span');

                $html .= html_writer::end_tag('div');

                // Cover to open action.
                $html .= html_writer::start_tag('div', ['class' => 'panel-cover']);
                $html .= $OUTPUT->pix_icon('i/preview', get_string('view'));
                $html .= html_writer::end_tag('div');

                $html .= html_writer::end_tag('div');
            }

            // Load one time if multiple instances be added in the page.
            if (!self::$genericloaded && $html !== '') {
                // Load templates and other general information.
                $renderable = new \block_boalist\output\main();
                $renderer = $this->page->get_renderer('block_boalist');

                $html .= $renderer->render($renderable);

                self::$genericloaded = true;
            }
        } else {
            debugging('BoA query did not return a resource list: ' . $query);
        }

        $this->content->text = $html;

        return $this->content;
    }

    public function instance_can_be_docked() {
        return false;
    }

    /**
     * Choose a preview image URL for a resource card.
     *
     * @param object $item BoA resource object.
     * @return string
     */
    private function choosepreview($item) {
        $fallback = '';
        if (!empty($item->manifest) && !empty($item->manifest->customicon)) {
            $fallback = $item->manifest->customicon . '?s=256';
        } else if (!empty($item->about)) {
            $fallback = $item->about . '.img?s=256';
        }

        if (empty($item->manifest) || !is_object($item->manifest)) {
            return $fallback;
        }

        $alternate = [];
        if (!empty($item->manifest->alternate)) {
            if (is_array($item->manifest->alternate)) {
                $alternate = $item->manifest->alternate;
            } else if (is_string($item->manifest->alternate)) {
                $alternate = [$item->manifest->alternate];
            }
        }

        if (empty($alternate)) {
            return $fallback;
        }

        $resourceid = !empty($item->id) ? (string)$item->id : '';
        if (strpos($resourceid, '/content/') !== false) {
            $alternatebase = substr($resourceid, strpos($resourceid, '/content/') + 9);
        } else if (!empty($item->manifest->entrypoint)) {
            $alternatebase = $item->manifest->entrypoint;
        } else {
            return $fallback;
        }

        $about = !empty($item->about) ? $item->about : '';
        $alterpath = $about . '/!/.alternate/' . $alternatebase;

        if (in_array('preview.png', $alternate, true)) {
            return $alterpath . '/preview.png';
        } else if (in_array('thumb.png', $alternate, true)) {
            return $alterpath . '/thumb.png';
        }

        return $fallback;
    }

}
